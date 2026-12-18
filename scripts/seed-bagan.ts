/**
 * Impor acara, seri, dan peserta ASLI dari Bagan BSR ke Firestore.
 *   npm run seed:bagan            (perbarui; status & foto tetap)
 *   npm run seed:bagan -- --reset (hapus SEMUA data lalu impor ulang)
 */
import { loadEnv } from "./env";

async function main() {
  loadEnv();
  const { syncFromBagan } = await import("../lib/bagan");
  const r = await syncFromBagan({ reset: process.argv.includes("--reset") });
  console.log(`Selesai: ${r.events} acara, ${r.heats} seri, ${r.writes} dokumen ditulis (${process.env.BAGAN_URL || "https://bagan-bsr.vercel.app"})`);
  process.exit(0);
}
main().catch((e) => {
  console.error(e);
  process.exit(1);
});
