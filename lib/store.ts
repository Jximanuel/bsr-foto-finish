/**
 * Penyimpanan data di Firestore dengan cache di memori tiap instance server.
 *
 * Setiap dokumen punya `updatedAt` (ms). Saat dibaca, instance hanya mengambil dokumen yang
 * berubah sejak terakhir kali (plus jeda 5 detik untuk selisih jam), jadi jumlah baca kecil
 * walau datanya 1.000+ peserta. Hapus = tanda `deleted: true` agar ikut terbaca sebagai perubahan.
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
const OVERLAP_MS = 5000;

type Stored<T> = T & { updatedAt: number; deleted?: boolean };
interface Cache {
  maps: { [K in Coll]: Map<string, Stored<Docs[K]>> };
  cursor: Record<Coll, number>;
  loaded: boolean;
  checkedAt: number;
  inflight?: Promise<void>;
  lastTs: number;
}

const g = globalThis as unknown as { _store?: Cache };
function cache(): Cache {
  if (!g._store) {
    g._store = {
      maps: { events: new Map(), heats: new Map(), entries: new Map(), photos: new Map() },
      cursor: { events: 0, heats: 0, entries: 0, photos: 0 },
      loaded: false,
      checkedAt: 0,
      lastTs: 0,
    };
  }
  return g._store;
}

/** Waktu tulis yang selalu naik di instance ini. */
function stamp() {
  const c = cache();
  c.lastTs = Math.max(Date.now(), c.lastTs + 1);
  return c.lastTs;
}

function apply<K extends Coll>(coll: K, id: string, v: Record<string, unknown>) {
  const c = cache();
  const map = c.maps[coll] as Map<string, Stored<Docs[K]>>;
  const cur = map.get(id);
  const ts = Number(v.updatedAt) || 0;
  if (cur && cur.updatedAt > ts) return;
  map.set(id, { ...(v as object), _id: id } as Stored<Docs[K]>);
  if (ts > c.cursor[coll]) c.cursor[coll] = ts;
}

/** Pastikan cache memuat perubahan terbaru. maxAgeMs: lewati jika baru dicek. */
export async function fresh(maxAgeMs = 400): Promise<void> {
  const c = cache();
  if (c.inflight) return c.inflight;
  if (c.loaded && Date.now() - c.checkedAt <= maxAgeMs) return;
  const started = Date.now();
  c.inflight = (async () => {
    await Promise.all(
      COLLS.map(async (coll) => {
        const ref = db().collection(coll);
        const snap = c.loaded ? await ref.where("updatedAt", ">=", c.cursor[coll] - OVERLAP_MS).get() : await ref.get();
        for (const d of snap.docs) apply(coll, d.id, d.data());
      })
    );
    c.loaded = true;
    c.checkedAt = started;
  })().finally(() => {
    c.inflight = undefined;
  });
  return c.inflight;
}

export function all<K extends Coll>(coll: K): Docs[K][] {
  const out: Docs[K][] = [];
  for (const v of cache().maps[coll].values()) if (!v.deleted) out.push(v as Docs[K]);
  return out;
}

export function get<K extends Coll>(coll: K, id: string): Docs[K] | undefined {
  const v = cache().maps[coll].get(id);
  return v && !v.deleted ? (v as Docs[K]) : undefined;
}

export type Op =
  | { coll: Coll; id: string; set: Record<string, unknown>; replace?: boolean }
  | { coll: Coll; id: string; del: true };

/** Tulis beberapa dokumen sekaligus (dipotong per 400). */
export async function write(ops: Op[]): Promise<void> {
  for (let i = 0; i < ops.length; i += 400) {
    const chunk = ops.slice(i, i + 400);
    const batch = db().batch();
    const local: [Coll, string, Record<string, unknown>][] = [];
    for (const op of chunk) {
      const ref = db().collection(op.coll).doc(op.id);
      const updatedAt = stamp();
      if ("del" in op) {
        batch.set(ref, { deleted: true, updatedAt }, { merge: true });
        const cur = cache().maps[op.coll].get(op.id);
        local.push([op.coll, op.id, { ...(cur ?? {}), deleted: true, updatedAt }]);
      } else {
        const { _id: _ignored, ...data } = op.set as { _id?: string };
        const v = { ...data, deleted: false, updatedAt };
        batch.set(ref, v, { merge: !op.replace });
        const cur = op.replace ? undefined : cache().maps[op.coll].get(op.id);
        local.push([op.coll, op.id, { ...(cur ?? {}), ...v }]);
      }
    }
    await batch.commit();
    for (const [coll, id, v] of local) apply(coll, id, v);
  }
}

export function put(coll: Coll, id: string, set: Record<string, unknown>, replace = false) {
  return write([{ coll, id, set, replace }]);
}

/** Buat dokumen hanya jika belum ada. false = sudah ada. */
export async function create(coll: Coll, id: string, set: Record<string, unknown>): Promise<boolean> {
  const updatedAt = stamp();
  const v = { ...set, deleted: false, updatedAt };
  try {
    await db().collection(coll).doc(id).create(v);
  } catch (e) {
    if ((e as { code?: number }).code === 6) return false; // ALREADY_EXISTS
    throw e;
  }
  apply(coll, id, v);
  return true;
}

/* ---------- Log (tidak di-cache) ---------- */
export async function addLog(heatId: string, actor: string, action: string, detail: string) {
  await db().collection("logs").add({ heatId, actor, action, detail, at: new Date().toISOString() });
}

export async function logsOf(heatId: string, limit = 100): Promise<LogDoc[]> {
  const snap = await db().collection("logs").where("heatId", "==", heatId).get();
  return snap.docs
    .map((d) => ({ ...(d.data() as Omit<LogDoc, "_id">), _id: d.id }))
    .sort((a, b) => (a.at < b.at ? 1 : -1))
    .slice(0, limit);
}

/** Hapus permanen semua data (hanya untuk skrip impor ulang). */
export async function wipeAll() {
  for (const coll of [...COLLS, "logs", "live", "photoData"]) {
    const ref = db().collection(coll);
    for (;;) {
      const snap = await ref.limit(400).get();
      if (snap.empty) break;
      const b = db().batch();
      snap.docs.forEach((d) => b.delete(d.ref));
      await b.commit();
    }
  }
  delete g._store;
}

export const serverTime = FieldValue.serverTimestamp;

/* ---------- Kunci id dokumen ---------- */
export const eventKey = (no: number) => `e${no}`;
export const heatKey = (eventNo: number, heatNo: number) => `h${eventNo}-${heatNo}`;
export const entryKey = (heatId: string, bib: string) => `${heatId}~${bib.replace(/[^\w-]/g, "_") || "x"}`;
export const isId = (id: string) => /^[\w~.-]{1,150}$/.test(id);

export const byOrder = <T extends { order?: number; lane?: number | null }>(a: T, b: T) =>
  (a.order ?? 0) - (b.order ?? 0) || (a.lane ?? 0) - (b.lane ?? 0);
