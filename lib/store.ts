/**
 * Penyimpanan data di Firestore, hemat kuota (cukup untuk paket gratis Spark).
 *
 * Tiap jenis data (acara, seri, peserta, foto) disimpan sebagai SATU dokumen `state/<jenis>`
 * berisi map `m` { id → data }. Dokumen `state/_ver` menyimpan nomor versi tiap jenis.
 * Server menyimpan salinan di memori; tiap permintaan cukup membaca `_ver` (1 baca) dan hanya
 * memuat ulang jenis yang versinya berubah. Server baru menyala = ±5 baca (bukan 1.000+).
 * Penulisan memakai set-merge per kolom, jadi beberapa server bisa menulis bersamaan tanpa saling timpa.
 */
import { FieldValue } from "firebase-admin/firestore";
import { db } from "./firebase";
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
}
export type Coll = keyof Docs;
const COLLS: Coll[] = ["events", "heats", "entries", "photos"];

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
      maps: { events: new Map(), heats: new Map(), entries: new Map(), photos: new Map() },
      ver: { events: -1, heats: -1, entries: -1, photos: -1 },
      loaded: false,
      checkedAt: 0,
    };
  }
  return g._store2;
}

const stateDoc = (coll: Coll | "_ver") => db().collection("state").doc(coll);

/** Pastikan salinan di memori sama dengan Firestore. maxAgeMs: lewati jika baru dicek. */
export async function fresh(maxAgeMs = 1500): Promise<void> {
  const c = cache();
  if (c.inflight) return c.inflight;
  if (c.loaded && Date.now() - c.checkedAt <= maxAgeMs) return;
  const started = Date.now();
  c.inflight = (async () => {
    const vs = ((await stateDoc("_ver").get()).data() ?? {}) as Partial<Record<Coll, number>>;
    const stale = COLLS.filter((k) => (vs[k] ?? 0) !== c.ver[k]);
    if (stale.length) {
      const snaps = await db().getAll(...stale.map((k) => stateDoc(k)));
      stale.forEach((k, i) => {
        const data = (snaps[i].data() ?? {}) as { m?: Record<string, Record<string, unknown>>; v?: number };
        const map = new Map<string, Docs[typeof k]>();
        for (const [id, v] of Object.entries(data.m ?? {})) map.set(id, { ...v, _id: id } as unknown as Docs[typeof k]);
        (c.maps as Record<Coll, Map<string, unknown>>)[k] = map;
        c.ver[k] = data.v ?? vs[k] ?? 0;
      });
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

/** Tulis beberapa perubahan sekaligus: satu set-merge per jenis data + naikkan versinya. */
export async function write(ops: Op[]): Promise<void> {
  if (!ops.length) return;
  const byColl = new Map<Coll, Op[]>();
  for (const op of ops) {
    if (!byColl.has(op.coll)) byColl.set(op.coll, []);
    byColl.get(op.coll)!.push(op);
  }
  const batch = db().batch();
  const verInc: Record<string, unknown> = {};
  for (const [coll, list] of byColl) {
    const m: Record<string, unknown> = {};
    for (const op of list) {
      if ("del" in op) m[op.id] = FieldValue.delete();
      else {
        const { _id: _ignored, ...data } = op.set as { _id?: string };
        // replace: hapus dulu lalu isi penuh tidak bisa dalam satu merge → tulis seluruh kolom yang dikenal
        m[op.id] = data;
      }
    }
    batch.set(stateDoc(coll), { m, v: FieldValue.increment(1) }, { merge: true });
    verInc[coll] = FieldValue.increment(1);
  }
  batch.set(stateDoc("_ver"), verInc, { merge: true });
  await batch.commit();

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
    // versi lokal sengaja tidak dinaikkan: pengecekan berikutnya memuat ulang dari Firestore
    // (aman bila server lain menulis di saat yang sama)
  }
}

export function put(coll: Coll, id: string, set: Record<string, unknown>, replace = false) {
  return write([{ coll, id, set, replace }]);
}

/** Buat data hanya jika belum ada. false = sudah ada. */
export async function create(coll: Coll, id: string, set: Record<string, unknown>): Promise<boolean> {
  await fresh(0);
  if (get(coll, id)) return false;
  await write([{ coll, id, set, replace: true }]);
  return true;
}

/* ---------- Log: satu dokumen per seri ---------- */
export async function addLog(heatId: string, actor: string, action: string, detail: string) {
  const at = new Date().toISOString();
  const item = { _id: `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`, heatId, actor, action, detail, at };
  await db().collection("logs").doc(heatId).set({ items: FieldValue.arrayUnion(item) }, { merge: true });
}

export async function logsOf(heatId: string, limit = 100): Promise<LogDoc[]> {
  const d = await db().collection("logs").doc(heatId).get();
  const items = ((d.data()?.items ?? []) as LogDoc[]).slice();
  return items.sort((a, b) => (a.at < b.at ? 1 : -1)).slice(0, limit);
}

/** Hapus permanen semua data (hanya untuk skrip impor ulang). */
export async function wipeAll() {
  for (const coll of ["state", "logs", "live", "photoData", "events", "heats", "entries", "photos"]) {
    const ref = db().collection(coll);
    for (;;) {
      const snap = await ref.limit(400).get();
      if (snap.empty) break;
      const b = db().batch();
      snap.docs.forEach((d) => b.delete(d.ref));
      await b.commit();
    }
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
