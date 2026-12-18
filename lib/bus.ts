/**
 * Sinyal realtime: tiap perubahan ditulis sebagai dokumen kecil di koleksi `live` Firestore.
 * Browser mendengarkan koleksi ini (onSnapshot) lalu memuat ulang data dari API.
 * Isinya hanya id seri, jenis perubahan, dan nama petugas (tanpa data atlet).
 */
import { db } from "./firebase";

export type BusEvent =
  | { type: "heat.updated"; heatId: string; status?: string; by?: string }
  | { type: "photo.added"; heatId: string; by?: string; label?: string }
  | { type: "heat.viewing"; heatId: string; viewingBy: string | null };

export async function emit(...evs: BusEvent[]) {
  if (!evs.length) return;
  const at = Date.now();
  const b = db().batch();
  evs.forEach((ev, i) => b.set(db().collection("live").doc(), { ...ev, at: at + i }));
  try {
    await b.commit();
  } catch (e) {
    console.warn("[live] gagal kirim sinyal:", (e as Error).message);
  }
}
