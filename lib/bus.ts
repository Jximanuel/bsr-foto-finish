/**
 * Sinyal realtime: tiap perubahan ditulis sebagai baris kecil di tabel `live` (Supabase Realtime).
 * Browser mendengarkan tabel ini lalu memuat ulang data dari API.
 * Isinya hanya id seri, jenis perubahan, dan nama petugas (tanpa data atlet).
 */
import { sb } from "./supa";

export type BusEvent =
  | { type: "heat.updated"; heatId: string; status?: string; by?: string }
  | { type: "photo.added"; heatId: string; by?: string; label?: string }
  | { type: "heat.viewing"; heatId: string; viewingBy: string | null };

export async function emit(...evs: BusEvent[]) {
  if (!evs.length) return;
  const { error } = await sb().from("live").insert(evs.map((ev) => ({ ev })));
  if (error) console.warn("[live] gagal kirim sinyal:", error.message);
  // Bersihkan sinyal lama sesekali (tabel tetap kecil)
  if (Math.random() < 0.02) {
    await sb().from("live").delete().lt("at", new Date(Date.now() - 3600_000).toISOString());
  }
}
