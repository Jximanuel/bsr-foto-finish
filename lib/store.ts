/**
 * Penyimpanan data di Supabase (Postgres, Singapura).
 *
 * Tabel `kv` berisi satu baris per dokumen (acara, seri, peserta, foto); `kv_ver` menyimpan
 * nomor versi tiap jenis. Server menyimpan salinan di memori; tiap permintaan cukup membaca
 * versi lewat satu panggilan `kv_load`, dan hanya memuat ulang jenis yang berubah.
 * Penulisan lewat `apply_ops` (satu transaksi), jadi beberapa server aman menulis bersamaan.
 */
import { rpc, sb } from "./supa";
import type { HeatStatus } from "./constants";

export interface EventDoc {
  _id: string;
  no: number;
  name: string;
  round: string;
  type: "individu" | "estafet";
  scheduled: string;
  finalFrom?: number | null;
}
export interface HeatDoc {
  _id: string;
  eventId: string;
  eventNo: number;
  eventName: string;
  round: string;
  heatNo: number;
  heatTotal: number;
  scheduled: string;
  order: number;
  status: HeatStatus;
  doneBy?: string | null;
  doneAt?: string | null;
  viewingBy?: string | null;
  viewingAt?: string | null;
  photoCount: number;
  lastPhotoAt?: string | null;
  lastPhotoBy?: string | null;
  thumbUrl?: string | null;
  extraPhoto?: boolean;
  baganAcara?: number | null;
  baganLomba?: string | null;
  baganBabak?: string | null;
  baganSeri?: number | null;
  baganError?: string | null;
  baganSyncedAt?: string | null;
  ocrWarn?: number;
  /** Admin meminta wasit mengirim ulang foto seri ini */
  resendRequest?: ResendRequest | null;
}
export interface ResendRequest {
  by: string;
  at: string;
  reason: string;
  photoId: string;
  filename?: string;
  /** Wasit pengirim foto yang salah */
  from: string;
}
export interface EntryDoc {
  _id: string;
  heatId: string;
  eventNo: number;
  lane: number | null;
  bib: string;
  name: string;
  club: string;
  teamMembers: { bib: string; name: string }[];
  timeCs?: number | null;
  timeRaw?: string | null;
  remark?: "DNS" | "DNF" | "DQ" | null;
  rank?: number | null;
  baganPending?: boolean;
  order: number;
}
export interface PhotoDoc {
  _id: string;
  heatId: string;
  url: string;
  filename: string;
  width?: number | null;
  height?: number | null;
  size?: number | null;
  clientId?: string | null;
  uploadedBy: string;
  uploadedAt: string;
  ocr?: Record<string, unknown> | null;
  /** Ditolak admin (salah seri / tidak jelas): tidak dihitung, menunggu foto ulang */
  rejected?: boolean;
  rejectedBy?: string | null;
  rejectedAt?: string | null;
}
export interface StaffDoc {
  _id: string;
  name: string;
  role: "wasit" | "admin";
  createdBy?: string | null;
  createdAt?: string | null;
}
export interface LogDoc {
  _id: string;
  heatId: string;
  actor: string;
  action: string;
  detail: string;
  at: string;
}

interface Docs {
  events: EventDoc;
  heats: HeatDoc;
  entries: EntryDoc;
  photos: PhotoDoc;
  staff: StaffDoc;
}
export type Coll = keyof Docs;
const COLLS: Coll[] = ["events", "heats", "entries", "photos", "staff"];

interface Cache {
  maps: { [K in Coll]: Map<string, Docs[K]> };
  ver: Record<Coll, number>;
  loaded: boolean;
  checkedAt: number;
  inflight?: Promise<void>;
}

const g = globalThis as unknown as { _store2?: Cache };
function cache(): Cache {
  if (!g._store2) {
    g._store2 = {
      maps: { events: new Map(), heats: new Map(), entries: new Map(), photos: new Map(), staff: new Map() },
      ver: { events: -1, heats: -1, entries: -1, photos: -1, staff: -1 },
      loaded: false,
      checkedAt: 0,
    };
  }
  return g._store2;
}

/** Pastikan salinan di memori sama dengan database. maxAgeMs: lewati jika baru dicek. */
export async function fresh(maxAgeMs = 1500): Promise<void> {
  const c = cache();
  if (c.inflight) return c.inflight;
  if (c.loaded && Date.now() - c.checkedAt <= maxAgeMs) return;
  const started = Date.now();
  c.inflight = (async () => {
    // Satu panggilan: versi + isi jenis yang belum dimuat. Jika ada yang berubah sesudahnya,
    // panggilan kedua memuat jenis itu saja.
    const first = c.loaded ? [] : COLLS;
    let r = await rpc<{ ver: Partial<Record<Coll, number>>; data: Partial<Record<Coll, Record<string, unknown>>> }>("kv_load", { p_colls: first });
    const stale = COLLS.filter((k) => !first.includes(k) && (r.ver[k] ?? 0) !== c.ver[k]);
    if (stale.length) {
      const r2 = await rpc<typeof r>("kv_load", { p_colls: stale });
      r = { ver: r2.ver, data: { ...r.data, ...r2.data } };
    }
    for (const k of [...first, ...stale]) {
      const map = new Map<string, Docs[typeof k]>();
      for (const [id, v] of Object.entries(r.data[k] ?? {})) map.set(id, { ...(v as object), _id: id } as unknown as Docs[typeof k]);
      (c.maps as Record<Coll, Map<string, unknown>>)[k] = map;
      c.ver[k] = r.ver[k] ?? 0;
    }
    c.loaded = true;
    c.checkedAt = started;
  })().finally(() => {
    c.inflight = undefined;
  });
  return c.inflight;
}

export function all<K extends Coll>(coll: K): Docs[K][] {
  return [...cache().maps[coll].values()] as Docs[K][];
}

export function get<K extends Coll>(coll: K, id: string): Docs[K] | undefined {
  return cache().maps[coll].get(id) as Docs[K] | undefined;
}

export type Op =
  | { coll: Coll; id: string; set: Record<string, unknown>; replace?: boolean }
  | { coll: Coll; id: string; del: true };

/** Tulis beberapa perubahan sekaligus dalam satu transaksi + naikkan versi jenisnya. */
export async function write(ops: Op[]): Promise<void> {
  if (!ops.length) return;
  const byColl = new Map<Coll, Op[]>();
  for (const op of ops) {
    if (!byColl.has(op.coll)) byColl.set(op.coll, []);
    byColl.get(op.coll)!.push(op);
  }
  const payload = ops.map((op) => {
    if ("del" in op) return { coll: op.coll, id: op.id, del: true };
    const { _id: _ignored, ...data } = op.set as { _id?: string };
    return { coll: op.coll, id: op.id, set: data, replace: !!op.replace };
  });
  await rpc("apply_ops", { ops: payload });

  // Salinan lokal
  const c = cache();
  for (const [coll, list] of byColl) {
    const map = c.maps[coll] as unknown as Map<string, Record<string, unknown>>;
    for (const op of list) {
      if ("del" in op) map.delete(op.id);
      else {
        const { _id: _ignored, ...data } = op.set as { _id?: string };
        map.set(op.id, { ...(op.replace ? {} : map.get(op.id) ?? {}), ...data, _id: op.id });
      }
    }
    // versi lokal sengaja tidak dinaikkan: pengecekan berikutnya memuat ulang dari database
    // (aman bila server lain menulis di saat yang sama)
  }
}

export function put(coll: Coll, id: string, set: Record<string, unknown>, replace = false) {
  return write([{ coll, id, set, replace }]);
}

/** Buat data hanya jika belum ada. false = sudah ada. */
export async function create(coll: Coll, id: string, set: Record<string, unknown>): Promise<boolean> {
  const { _id: _ignored, ...data } = set as { _id?: string };
  const ok = await rpc<boolean>("kv_create", { p_coll: coll, p_id: id, p_data: data });
  if (ok) (cache().maps[coll] as unknown as Map<string, Record<string, unknown>>).set(id, { ...data, _id: id });
  return ok;
}

/* ---------- Log per seri ---------- */
export async function addLog(heatId: string, actor: string, action: string, detail: string) {
  const { error } = await sb().from("logs").insert({ heat_id: heatId, actor, action, detail });
  if (error) console.warn("[log] gagal:", error.message);
}

export async function logsOf(heatId: string, limit = 100): Promise<LogDoc[]> {
  const { data, error } = await sb()
    .from("logs")
    .select("id, heat_id, actor, action, detail, at")
    .eq("heat_id", heatId)
    .order("at", { ascending: false })
    .limit(limit);
  if (error) throw new Error(error.message);
  return (data ?? []).map((r) => ({ _id: String(r.id), heatId: r.heat_id, actor: r.actor, action: r.action, detail: r.detail, at: r.at }));
}

/** Hapus permanen semua data dan foto (hanya untuk skrip impor ulang). */
export async function wipeAll() {
  await rpc("wipe_all");
  const st = sb().storage.from("photos");
  for (;;) {
    const { data } = await st.list("foto-finish", { limit: 500 });
    if (!data?.length) break;
    await st.remove(data.map((f) => `foto-finish/${f.name}`));
  }
  delete g._store2;
}

/* ---------- Kunci id ---------- */
export const eventKey = (no: number) => `e${no}`;
export const heatKey = (eventNo: number, heatNo: number) => `h${eventNo}-${heatNo}`;
export const entryKey = (heatId: string, bib: string) => `${heatId}~${bib.replace(/[^\w-]/g, "_") || "x"}`;
export const isId = (id: string) => /^[\w~-]{1,150}$/.test(id);

export const byOrder = <T extends { order?: number; lane?: number | null }>(a: T, b: T) =>
  (a.order ?? 0) - (b.order ?? 0) || (a.lane ?? 0) - (b.lane ?? 0);
