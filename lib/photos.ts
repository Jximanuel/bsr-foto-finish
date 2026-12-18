/**
 * Penyimpanan file foto di Supabase Storage (bucket privat `photos`, Singapura).
 * Browser membuka foto lewat URL bertanda tangan langsung dari Supabase (tidak lewat server Vercel).
 */
import { sb } from "./supa";
import { all, get, put, type HeatDoc } from "./store";

export const PHOTO_DIR = "foto-finish";
const BUCKET = "photos";
const URL_TTL_S = 2 * 24 * 3600;

export async function savePhotoFile(filename: string, data: Buffer, contentType: string) {
  const { error } = await sb()
    .storage.from(BUCKET)
    .upload(`${PHOTO_DIR}/${filename}`, data, { contentType, upsert: true, cacheControl: "31536000" });
  if (error) throw new Error(`Gagal simpan foto: ${error.message}`);
}

/** Hapus file foto dari penyimpanan. */
export async function deletePhotoFile(filename: string) {
  const { error } = await sb().storage.from(BUCKET).remove([`${PHOTO_DIR}/${filename}`]);
  if (error) console.warn("[foto] gagal hapus file:", error.message);
  g._signed?.delete(filename);
}

/** URL bertanda tangan. Disimpan di memori ±1 hari agar URL-nya sama → browser memakai cache. */
const g = globalThis as unknown as { _signed?: Map<string, { url: string; until: number }> };
export async function readPhoto(filename: string): Promise<{ url: string } | null> {
  const memo = (g._signed ??= new Map());
  const hit = memo.get(filename);
  if (hit && hit.until > Date.now()) return { url: hit.url };
  const { data, error } = await sb().storage.from(BUCKET).createSignedUrl(`${PHOTO_DIR}/${filename}`, URL_TTL_S);
  if (error || !data?.signedUrl) return null;
  if (memo.size > 5000) memo.clear();
  memo.set(filename, { url: data.signedUrl, until: Date.now() + 24 * 3600_000 });
  return { url: data.signedUrl };
}

/** Hitung ulang jumlah foto, thumbnail, dan foto terakhir sebuah seri. */
export function photoSummary(heatId: string): Partial<HeatDoc> {
  const photos = all("photos")
    .filter((p) => p.heatId === heatId && !p.rejected)
    .sort((a, b) => (a.uploadedAt < b.uploadedAt ? -1 : 1));
  const last = photos[photos.length - 1];
  const heat = get("heats", heatId);
  return {
    photoCount: photos.length,
    thumbUrl: photos[0]?.url ?? null,
    lastPhotoAt: last?.uploadedAt ?? null,
    lastPhotoBy: last?.uploadedBy ?? null,
    ...(photos.length === 0 && heat?.status === "pending" ? { status: "no_photo" as const } : {}),
  };
}

export async function refreshHeatPhotos(heatId: string, extra: Partial<HeatDoc> = {}) {
  await put("heats", heatId, { ...photoSummary(heatId), ...extra });
}
