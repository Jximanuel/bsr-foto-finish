/**
 * Cek kesesuaian foto Lembar Juri Finish dengan seri tujuannya.
 *
 * 1. Model ML Python (api/ocr.py, RapidOCR PP-OCRv3) membaca semua teks di foto.
 * 2. Di sini teks dicocokkan ke data: "Acara N", "Seri X/Y", nama acara, nomor dada, dan nama peserta.
 * 3. Setiap seri diberi skor; jika seri lain jauh lebih cocok daripada seri tujuan → "tidak_sesuai".
 */
import { all, get, put, type HeatDoc, type PhotoDoc } from "./store";
import { readPhoto } from "./photos";
import { emit } from "./bus";

export type OcrStatus = "cocok" | "tidak_sesuai" | "tidak_terbaca" | "gagal";

export interface OcrResult {
  status: OcrStatus;
  /** Ringkasan yang terbaca, mis. "Acara 1 · 800 Meter SD Putri · Seri 1/1 · 8 no. dada cocok" */
  summary: string;
  readAcara: number | null;
  readSeri: number | null;
  readSeriTotal: number | null;
  readEventName: string | null;
  bibsMatched: number;
  namesMatched: number;
  /** Seri yang paling cocok bila berbeda dari seri tujuan */
  suggestedHeatId: string | null;
  suggestedLabel: string | null;
  /** Teks hasil baca (disimpan agar bisa dicocokkan ulang tanpa membaca ulang foto) */
  texts: string[];
  checkedAt: string;
  ms?: number;
  dismissed?: boolean;
  error?: string;
}

interface OcrLine {
  text: string;
  conf: number;
}

const norm = (s: string) =>
  s
    .toUpperCase()
    .normalize("NFKD")
    .replace(/[^A-Z0-9/]/g, "");

const heatLabel = (h: HeatDoc) => `Acara ${h.eventNo} · ${h.eventName} · Seri ${h.heatNo}/${h.heatTotal}`;

/* ---------- Membaca angka acara & seri ---------- */
function readNumbers(lines: string[]) {
  let acara: number | null = null;
  let seri: number | null = null;
  let seriTotal: number | null = null;
  for (const raw of lines) {
    const t = norm(raw);
    if (acara === null) {
      const m = t.match(/ACARA(\d{1,2})(?!\d)/);
      if (m) acara = Number(m[1]);
    }
    if (seri === null) {
      const m = t.match(/SERI(\d{1,2})[/IL|](\d{1,2})/) ?? t.match(/SERI(\d{1,2})(?!\d)/);
      if (m) {
        seri = Number(m[1]);
        seriTotal = m[2] ? Number(m[2]) : null;
      }
    }
  }
  return { acara, seri, seriTotal };
}

/* ---------- Mencocokkan teks ke data ---------- */
interface Index {
  byHeat: Map<string, { bibs: Set<string>; names: string[] }>;
}
let cachedIndex: { key: string; idx: Index } | null = null;

function buildIndex(): Index {
  const entries = all("entries");
  const key = `${entries.length}:${all("heats").length}`;
  if (cachedIndex?.key === key) return cachedIndex.idx;
  const byHeat = new Map<string, { bibs: Set<string>; names: string[] }>();
  for (const e of entries) {
    let h = byHeat.get(e.heatId);
    if (!h) byHeat.set(e.heatId, (h = { bibs: new Set(), names: [] }));
    const people = e.teamMembers?.length ? e.teamMembers : [{ bib: e.bib, name: e.name }];
    for (const p of people) {
      if (/^\d{1,4}$/.test(p.bib)) h.bibs.add(p.bib);
      const n = norm(p.name);
      if (n.length >= 6) h.names.push(n);
    }
  }
  const idx = { byHeat };
  cachedIndex = { key, idx };
  return idx;
}

/** Nama dianggap cocok jika baris OCR (≥6 huruf) sama dengan, atau awal dari, nama di data (lembar memotong nama panjang). */
function nameHits(names: string[], tokens: string[]) {
  let n = 0;
  for (const name of names) {
    if (tokens.some((t) => t === name || (t.length >= 8 && name.startsWith(t)) || (name.length >= 8 && t.includes(name)))) n++;
  }
  return n;
}

export function analyze(texts: string[], heatId: string): Omit<OcrResult, "checkedAt" | "ms" | "texts"> {
  const current = get("heats", heatId);
  const { acara, seri, seriTotal } = readNumbers(texts);
  const tokens = texts.map((t) => norm(t).replace(/\/+$/, "")).filter((t) => t.length >= 6);
  const bibsRead = new Set(texts.map((t) => t.trim()).filter((t) => /^\d{1,4}$/.test(t)));
  const full = texts.map(norm).join("|");

  // Nama acara yang terbaca (nama terpanjang yang muncul utuh)
  const events = all("events").sort((a, b) => norm(b.name).length - norm(a.name).length);
  const ev = events.find((e) => norm(e.name).length >= 8 && full.includes(norm(e.name))) ?? null;

  const idx = buildIndex();
  const scoreOf = (h: HeatDoc) => {
    const d = idx.byHeat.get(h._id);
    const bibs = d ? [...bibsRead].filter((b) => d.bibs.has(b)).length : 0;
    const names = d ? nameHits(d.names, tokens) : 0;
    const sameEvent = acara === h.eventNo || ev?._id === h.eventId;
    let s = 0;
    if (acara === h.eventNo) s += 4;
    if (ev && ev._id === h.eventId) s += 3;
    if (sameEvent && seri === h.heatNo) s += 3;
    if (sameEvent && seriTotal !== null && seriTotal !== h.heatTotal) s -= 2;
    s += Math.min(bibs, 8) * 1.5 + Math.min(names, 8) * 1.5;
    return { s, bibs, names };
  };

  const heats = all("heats");
  let best: HeatDoc | null = null;
  let bestScore = { s: 0, bibs: 0, names: 0 };
  for (const h of heats) {
    const sc = scoreOf(h);
    if (sc.s > bestScore.s) {
      best = h;
      bestScore = sc;
    }
  }
  const cur = current ? scoreOf(current) : { s: 0, bibs: 0, names: 0 };

  const parts: string[] = [];
  if (acara !== null) parts.push(`Acara ${acara}`);
  if (ev) parts.push(ev.name);
  if (seri !== null) parts.push(`Seri ${seri}${seriTotal !== null ? `/${seriTotal}` : ""}`);
  const ref = best && bestScore.s > cur.s ? bestScore : cur;
  if (ref.bibs) parts.push(`${ref.bibs} no. dada cocok`);
  if (ref.names) parts.push(`${ref.names} nama cocok`);
  const summary = parts.length ? parts.join(" · ") : "Tidak ada acara, seri, atau nama yang terbaca";

  const base = {
    summary,
    readAcara: acara,
    readSeri: seri,
    readSeriTotal: seriTotal,
    readEventName: ev?.name ?? null,
    bibsMatched: ref.bibs,
    namesMatched: ref.names,
  };
  if (bestScore.s < 3 && cur.s < 3) return { ...base, status: "tidak_terbaca", suggestedHeatId: null, suggestedLabel: null };
  // Seri tujuan cukup cocok, atau tidak ada seri lain yang jelas lebih cocok
  if (!best || best._id === heatId || bestScore.s <= cur.s + 1) {
    return { ...base, status: "cocok", suggestedHeatId: null, suggestedLabel: null };
  }
  return { ...base, status: "tidak_sesuai", suggestedHeatId: best._id, suggestedLabel: heatLabel(best) };
}

/* ---------- Memanggil model Python ---------- */
function ocrUrl(origin: string) {
  return process.env.OCR_URL || `${origin.replace(/\/+$/, "")}/api/ocr`;
}

async function readTexts(photo: PhotoDoc, origin: string): Promise<{ texts: string[]; ms: number }> {
  const secret = process.env.OCR_SECRET;
  if (!secret) throw new Error("OCR_SECRET belum diisi");
  const f = await readPhoto(photo.filename);
  if (!f) throw new Error("Foto tidak ditemukan di penyimpanan");
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 55_000);
  try {
    const r = await fetch(ocrUrl(origin), {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-ocr-secret": secret },
      body: JSON.stringify({ url: f.url }),
      signal: ctrl.signal,
      cache: "no-store",
    });
    const data = (await r.json().catch(() => ({}))) as { lines?: OcrLine[]; ms?: number; error?: string };
    if (!r.ok) throw new Error(data.error || `Model OCR gagal (${r.status})`);
    const texts = (data.lines ?? []).filter((l) => l.conf >= 0.5).map((l) => l.text);
    return { texts, ms: data.ms ?? 0 };
  } finally {
    clearTimeout(timer);
  }
}

/** Jumlah foto bermasalah (tidak sesuai & belum diabaikan) di sebuah seri. */
export function ocrWarnOf(heatId: string) {
  return all("photos").filter((p) => {
    const o = (p as PhotoDoc & { ocr?: OcrResult }).ocr;
    return p.heatId === heatId && !p.rejected && o?.status === "tidak_sesuai" && !o.dismissed;
  }).length;
}

export async function syncHeatWarn(heatId: string) {
  const h = get("heats", heatId);
  if (!h) return;
  const n = ocrWarnOf(heatId);
  if (((h as HeatDoc & { ocrWarn?: number }).ocrWarn ?? 0) !== n) await put("heats", heatId, { ocrWarn: n });
}

/** Baca foto dengan model ML lalu simpan hasil pencocokannya. */
export async function checkPhoto(photoId: string, origin: string): Promise<OcrResult> {
  const photo = get("photos", photoId);
  if (!photo) throw new Error("Foto tidak ditemukan");
  let result: OcrResult;
  try {
    const { texts, ms } = await readTexts(photo, origin);
    result = { ...analyze(texts, photo.heatId), texts, ms, checkedAt: new Date().toISOString() };
  } catch (e) {
    result = {
      status: "gagal",
      summary: "Foto belum bisa dibaca otomatis",
      error: (e as Error).message,
      readAcara: null,
      readSeri: null,
      readSeriTotal: null,
      readEventName: null,
      bibsMatched: 0,
      namesMatched: 0,
      suggestedHeatId: null,
      suggestedLabel: null,
      texts: [],
      checkedAt: new Date().toISOString(),
    };
  }
  await put("photos", photoId, { ocr: result });
  await syncHeatWarn(photo.heatId);
  await emit({ type: "heat.updated", heatId: photo.heatId, by: "Pemeriksa foto" });
  return result;
}

/** Cocokkan ulang teks yang sudah terbaca (mis. setelah foto dipindah), tanpa membaca ulang foto. */
export async function recheckPhoto(photoId: string) {
  const photo = get("photos", photoId) as (PhotoDoc & { ocr?: OcrResult }) | undefined;
  if (!photo?.ocr?.texts?.length) return;
  const r = { ...photo.ocr, ...analyze(photo.ocr.texts, photo.heatId), dismissed: false };
  await put("photos", photoId, { ocr: r });
  await syncHeatWarn(photo.heatId);
}

export async function dismissPhoto(photoId: string) {
  const photo = get("photos", photoId) as (PhotoDoc & { ocr?: OcrResult }) | undefined;
  if (!photo?.ocr) return;
  await put("photos", photoId, { ocr: { ...photo.ocr, dismissed: true } });
  await syncHeatWarn(photo.heatId);
  await emit({ type: "heat.updated", heatId: photo.heatId, by: "Admin" });
}
