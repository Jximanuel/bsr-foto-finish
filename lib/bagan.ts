/**
 * Sinkron dengan Bagan BSR (https://bagan-bsr.vercel.app).
 *  - Tarik: GET  /api/hasil            → acara, seri, peserta, waktu, finalis (publik)
 *  - Kirim: POST /api/hasil {entri:[]} → simpan waktu & KET. (header x-kode-admin)
 * Format entri mengikuti tombol "Simpan" di hasil-input.html.
 */
import { rpc, sb } from "./supa";
import { addLog, all, entryKey, eventKey, fresh, get, heatKey, put, wipeAll, write, type Op } from "./store";
import { emit, type BusEvent } from "./bus";
import { parseTime, toBaganTime } from "./time";
import jadwalSeri from "../data/jadwal-seri.json";

/** Jam ± tiap seri dari Lembar Juri Finish (PDF). Kunci "acara-seri". */
const JADWAL = jadwalSeri as Record<string, string>;

const TIMEOUT_MS = 12000;

function baseUrl() {
  return (process.env.BAGAN_URL || "https://bagan-bsr.vercel.app").replace(/\/+$/, "");
}

const pad = (n: number) => String(n).padStart(2, "0");

/* ---------- Bentuk data Bagan ---------- */
interface BRow {
  seri: number;
  lintasan: number;
  bib: string;
  nama: string;
  klub: string;
  bibs?: string[];
  pelari?: string[] | null;
  waktu: string;
  status: string;
  rank: number | null;
}
interface BLomba {
  no: number;
  nama: string;
  jenjang: string;
  gender: string;
  unit: "atlet" | "tim";
  waktu: string;
  babak: string;
  babak1: string;
  seriJumlah: number;
  final: [number, string] | null;
  putaran1: { peringkat: BRow[] };
  hasilFinal?: { peringkat: BRow[] };
}
interface BData {
  terpasang: boolean;
  lomba: BLomba[];
  diperbarui: string;
}

async function fetchJson(url: string, init?: RequestInit) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
  try {
    return await fetch(url, { ...init, signal: ctrl.signal, cache: "no-store" });
  } finally {
    clearTimeout(t);
  }
}

export async function fetchBagan(): Promise<BData> {
  const r = await fetchJson(`${baseUrl()}/api/hasil?t=${Date.now()}`);
  const j = await r.json();
  if (!r.ok || j.galat) throw new Error(j.galat || `Bagan GET ${r.status}`);
  return j as BData;
}

/* ---------- Rencana acara/seri dari Bagan ---------- */
interface PlanRow {
  lane: number;
  bib: string;
  name: string;
  club: string;
  teamMembers: { bib: string; name: string }[];
  timeRaw: string;
  remark: string | null;
  rank: number | null;
}
interface PlanHeat {
  heatNo: number;
  heatTotal: number;
  scheduled: string;
  bagan: { acara: number; lomba: string; babak: string; seri: number };
  rows: PlanRow[];
}
interface PlanEvent {
  no: number;
  name: string;
  round: string;
  type: "individu" | "estafet";
  scheduled: string;
  finalFrom?: number;
  heats: PlanHeat[];
}

function addMinutes(hhmm: string, add: number) {
  const m = /^(\d{1,2})[.:](\d{2})$/.exec(hhmm || "");
  if (!m) return hhmm || "";
  const t = Number(m[1]) * 60 + Number(m[2]) + add;
  return `${pad((t - (t % 60)) / 60)}.${pad(t % 60)}`;
}

function toRow(r: BRow, tim: boolean): PlanRow {
  return {
    lane: r.lintasan,
    bib: String(r.bib ?? ""),
    name: r.nama ?? "",
    club: r.klub ?? "",
    teamMembers: tim && r.bibs ? r.bibs.map((b, i) => ({ bib: b, name: r.pelari?.[i] ?? "" })) : [],
    timeRaw: r.waktu ?? "",
    remark: r.status === "DNS" || r.status === "DNF" || r.status === "DQ" ? r.status : null,
    rank: r.rank ?? null,
  };
}

/** Nomor lomba yang tidak memakai bukti foto finish di aplikasi ini (tetap ada di Bagan). */
const SKIP_LOMBA = /^800\s*Meter/i;

export function buildPlan(d: BData): PlanEvent[] {
  const out: PlanEvent[] = [];
  for (const l of d.lomba) {
    if (SKIP_LOMBA.test(l.nama)) continue;
    const tim = l.unit === "tim";
    const lomba = `${l.nama} ${l.jenjang} ${l.gender}`;
    // Bagan hanya punya jam mulai acara: jam tiap seri diambil dari Lembar Juri (data/jadwal-seri.json), kalau tidak ada diperkirakan
    const step = /800/.test(l.nama) ? 5 : tim ? 5 : 2;
    const n = l.seriJumlah || 1;
    out.push({
      no: l.no,
      name: lomba,
      round: l.babak1 === "penyisihan" ? "Penyisihan" : l.babak || "Final langsung",
      type: tim ? "estafet" : "individu",
      scheduled: l.waktu,
      heats: Array.from({ length: n }, (_, i) => ({
        heatNo: i + 1,
        heatTotal: n,
        scheduled: JADWAL[`${l.no}-${i + 1}`] ?? addMinutes(l.waktu, i * step),
        bagan: { acara: l.no, lomba, babak: l.babak1 === "penyisihan" ? "penyisihan" : "final", seri: i + 1 },
        rows: l.putaran1.peringkat.filter((r) => r.seri === i + 1).map((r) => toRow(r, tim)),
      })),
    });
    if (l.final) {
      out.push({
        no: l.final[0],
        name: lomba,
        round: "Final",
        type: tim ? "estafet" : "individu",
        scheduled: l.final[1],
        finalFrom: l.no,
        heats: [
          {
            heatNo: 1,
            heatTotal: 1,
            scheduled: l.final[1],
            bagan: { acara: l.no, lomba: `${lomba} (Final, Acara ${pad(l.final[0])})`, babak: "final", seri: 1 },
            rows: (l.hasilFinal?.peringkat ?? []).map((r) => toRow(r, tim)),
          },
        ],
      });
    }
  }
  return out;
}

function minutes(s?: string) {
  const m = /^(\d{1,2})[.:](\d{2})$/.exec(s ?? "");
  return m ? Number(m[1]) * 60 + Number(m[2]) : 9999;
}

const same = (a: unknown, b: unknown) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);

/* ---------- Tarik dari Bagan ---------- */
export async function syncFromBagan(opts: { reset?: boolean; quiet?: boolean } = {}) {
  const plan = buildPlan(await fetchBagan());
  if (opts.reset) await wipeAll();
  await fresh(0);

  const flat = plan.flatMap((e) => e.heats.map((h) => ({ e, h })));
  flat.sort((a, b) => minutes(a.h.scheduled) - minutes(b.h.scheduled) || a.e.no - b.e.no || a.h.heatNo - b.h.heatNo);
  const order = new Map(flat.map((x, i) => [x.h, i + 1]));

  const entriesByHeat = new Map<string, ReturnType<typeof all<"entries">>>();
  for (const e of all("entries")) {
    if (!entriesByHeat.has(e.heatId)) entriesByHeat.set(e.heatId, []);
    entriesByHeat.get(e.heatId)!.push(e);
  }

  const ops: Op[] = [];
  const changed = new Set<string>();
  let created = 0;

  for (const pe of plan) {
    const evId = eventKey(pe.no);
    const ev = get("events", evId);
    const evFields = { no: pe.no, name: pe.name, round: pe.round, type: pe.type, scheduled: pe.scheduled, finalFrom: pe.finalFrom ?? null };
    if (!ev) created++;
    if (!ev || (Object.keys(evFields) as (keyof typeof evFields)[]).some((k) => !same(ev[k], evFields[k]))) {
      ops.push({ coll: "events", id: evId, set: evFields });
    }

    for (const ph of pe.heats) {
      const heatId = heatKey(pe.no, ph.heatNo);
      const heat = get("heats", heatId);
      const hFields = {
        eventId: evId,
        eventNo: pe.no,
        eventName: pe.name,
        round: pe.round,
        heatNo: ph.heatNo,
        heatTotal: ph.heatTotal,
        scheduled: ph.scheduled,
        order: order.get(ph) ?? 0,
        baganAcara: ph.bagan.acara,
        baganLomba: ph.bagan.lomba,
        baganBabak: ph.bagan.babak,
        baganSeri: ph.bagan.seri,
      };
      if (!heat) {
        ops.push({ coll: "heats", id: heatId, set: { ...hFields, status: "no_photo", photoCount: 0 } });
      } else if ((Object.keys(hFields) as (keyof typeof hFields)[]).some((k) => !same(heat[k], hFields[k]))) {
        ops.push({ coll: "heats", id: heatId, set: hFields });
        changed.add(heatId);
      }

      // Baris peserta: cocokkan per no. dada
      const existing = entriesByHeat.get(heatId) ?? [];
      const byBib = new Map(existing.map((e) => [e.bib, e]));
      const keep = new Set<string>();
      ph.rows.forEach((r, i) => {
        const cur = byBib.get(r.bib);
        const timeCs = r.timeRaw ? (() => { const p = parseTime(r.timeRaw); return p.ok ? p.cs : null; })() : null;
        const base = { heatId, eventNo: pe.no, bib: r.bib, lane: r.lane, name: r.name, club: r.club, teamMembers: r.teamMembers, order: i, rank: r.rank };
        if (!cur) {
          ops.push({ coll: "entries", id: entryKey(heatId, r.bib), set: { ...base, timeRaw: r.timeRaw || null, timeCs, remark: r.remark, baganPending: false } });
          changed.add(heatId);
          return;
        }
        keep.add(cur._id);
        // Bagan tidak mengirim nama pelari cadangan (C): pertahankan nama yang sudah diisi (mis. dari start list PDF)
        base.teamMembers = base.teamMembers.map((m) => (m.name ? m : { ...m, name: cur.teamMembers?.find((x) => x.bib === m.bib)?.name ?? "" }));
        const set: Record<string, unknown> = {};
        for (const k of ["lane", "name", "club", "order", "teamMembers", "rank"] as const) if (!same(cur[k], base[k])) set[k] = base[k];
        // Jangan timpa waktu yang baru diisi di sini dan belum terkirim ke Bagan
        if (!cur.baganPending) {
          if ((cur.timeRaw ?? "") !== r.timeRaw) {
            set.timeRaw = r.timeRaw || null;
            set.timeCs = timeCs;
          }
          if ((cur.remark ?? null) !== r.remark) set.remark = r.remark;
        }
        if (Object.keys(set).length) {
          ops.push({ coll: "entries", id: cur._id, set });
          changed.add(heatId);
        }
      });
      // Peserta yang tidak ada lagi di Bagan (mis. pindah seri / finalis berubah) dihapus
      for (const e of existing) {
        if (!keep.has(e._id) && !e.baganPending) {
          ops.push({ coll: "entries", id: e._id, del: true });
          changed.add(heatId);
        }
      }
    }
  }

  // Acara/seri yang tidak ada lagi di rencana (mis. 800 m dikecualikan) dihapus, kecuali sudah punya foto
  const plannedHeats = new Set(flat.map(({ e, h }) => heatKey(e.no, h.heatNo)));
  const plannedEvents = new Set(plan.map((e) => eventKey(e.no)));
  const withPhotos = new Set(all("photos").map((p) => p.heatId));
  for (const h of all("heats")) {
    if (plannedHeats.has(h._id) || withPhotos.has(h._id)) continue;
    ops.push({ coll: "heats", id: h._id, del: true });
    for (const e of entriesByHeat.get(h._id) ?? []) ops.push({ coll: "entries", id: e._id, del: true });
    changed.add(h._id);
  }
  for (const ev of all("events")) {
    if (!plannedEvents.has(ev._id) && !all("heats").some((h) => h.eventId === ev._id && withPhotos.has(h._id))) ops.push({ coll: "events", id: ev._id, del: true });
  }

  await write(ops);
  if (!opts.reset && changed.size) {
    await emit(...[...changed].map((id): BusEvent => ({ type: "heat.updated", heatId: id, by: "Bagan" })));
  }
  if (!opts.quiet) console.log(`[bagan] sinkron: ${plan.length} acara, ${flat.length} seri, ${changed.size} seri berubah${created ? `, ${created} acara baru` : ""}`);
  return { events: plan.length, heats: flat.length, changed: changed.size, writes: ops.length };
}

/* ---------- Kirim ke Bagan ---------- */
const pushLocks = new Map<string, Promise<{ ok: boolean; sent: number; error?: string }>>();

/** Kirim baris yang tertunda; satu seri tidak dikirim dua kali bersamaan (di instance ini). */
export async function pushHeatToBagan(heatId: string): Promise<{ ok: boolean; sent: number; error?: string }> {
  const running = pushLocks.get(heatId);
  if (running) await running.catch(() => {});
  const p = doPush(heatId);
  pushLocks.set(heatId, p);
  try {
    return await p;
  } finally {
    if (pushLocks.get(heatId) === p) pushLocks.delete(heatId);
  }
}

async function doPush(heatId: string): Promise<{ ok: boolean; sent: number; error?: string }> {
  await fresh(0);
  const heat = get("heats", heatId);
  if (!heat) return { ok: false, sent: 0, error: "Seri tidak ditemukan" };
  const pending = all("entries").filter((e) => e.heatId === heatId && e.baganPending);
  if (!pending.length) return { ok: true, sent: 0 };

  const fail = async (error: string) => {
    if (heat.baganError !== error) {
      await put("heats", heatId, { baganError: error });
      await emit({ type: "heat.updated", heatId, by: "Bagan" });
    }
    return { ok: false, sent: 0, error };
  };

  const kode = process.env.BAGAN_KODE;
  if (!kode) return fail("BAGAN_KODE belum diatur di server");
  if (heat.baganAcara == null) return fail("Seri ini tidak terhubung ke Bagan (impor ulang dari Bagan)");

  const entri = pending.map((e) => ({
    acara: heat.baganAcara,
    lomba: heat.baganLomba,
    babak: heat.baganBabak,
    seri: heat.baganSeri,
    lintasan: e.lane,
    bib: e.bib,
    nama: e.name,
    klub: e.club,
    waktu: e.remark ? "" : toBaganTime(e.timeRaw ?? ""),
    status: e.remark ?? "",
  }));

  try {
    const r = await fetchJson(`${baseUrl()}/api/hasil`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-kode-admin": kode },
      body: JSON.stringify({ entri }),
    });
    if (r.status === 401) return fail("Kode admin Bagan ditolak (cek BAGAN_KODE)");
    const j = (await r.json().catch(() => ({}))) as { ok?: boolean; galat?: string };
    if (!r.ok || !j.ok) return fail(`Bagan menolak: ${j.galat || `HTTP ${r.status}`}`);
  } catch (e) {
    return fail(`Bagan tidak terjangkau: ${(e as Error).name === "AbortError" ? "waktu habis" : (e as Error).message}`);
  }

  // Hanya baris yang tidak diubah lagi selama pengiriman yang ditandai terkirim
  await fresh(0);
  const ops: Op[] = [];
  for (const e of pending) {
    const now = get("entries", e._id);
    if (now && (now.timeRaw ?? null) === (e.timeRaw ?? null) && (now.remark ?? null) === (e.remark ?? null)) {
      ops.push({ coll: "entries", id: e._id, set: { baganPending: false } });
    }
  }
  ops.push({ coll: "heats", id: heatId, set: { baganError: null, baganSyncedAt: new Date().toISOString() } });
  await write(ops);
  await addLog(heatId, "Sistem", "bagan", `${entri.length} baris terkirim ke Bagan`);
  await emit({ type: "heat.updated", heatId, by: "Bagan" });
  return { ok: true, sent: entri.length };
}

/* ---------- Sinkron berkala tanpa proses latar (cocok untuk Vercel) ---------- */
/**
 * Dipanggil oleh browser petugas yang sedang terbuka. Kunci di database (take_lock) memastikan
 * hanya satu sinkron per BAGAN_SYNC_SECONDS walau banyak petugas dan banyak instance server.
 */
export async function baganTick(): Promise<{ ran: boolean; error?: string }> {
  if (process.env.BAGAN_SYNC === "off") return { ran: false };
  const every = Number(process.env.BAGAN_SYNC_SECONDS || 20) * 1000;
  const now = Date.now();
  const mem = globalThis as unknown as { _baganNextAt?: number };
  if (mem._baganNextAt && mem._baganNextAt > now) return { ran: false };
  const got = await rpc<boolean>("take_lock", { p_name: "bagan", p_ms: every });
  mem._baganNextAt = now + every;
  if (!got) return { ran: false };
  const setMeta = (data: Record<string, unknown>) => sb().from("meta").upsert({ id: "bagan", data, updated_at: new Date().toISOString() });
  try {
    await fresh(0);
    const ids = [...new Set(all("entries").filter((e) => e.baganPending).map((e) => e.heatId))];
    for (const id of ids) await pushHeatToBagan(id);
    const r = await syncFromBagan({ quiet: true });
    if (r.changed || Date.now() % 300_000 < every) await setMeta({ lastOkAt: Date.now(), lastChanged: r.changed, lastError: null });
    return { ran: true };
  } catch (e) {
    const error = (e as Error).message;
    await setMeta({ lastError: error, lastErrorAt: Date.now() });
    return { ran: true, error };
  }
}
