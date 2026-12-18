import { bucket } from "./firebase";
import { all, get, put, type HeatDoc } from "./store";

export const PHOTO_DIR = "foto-finish";

export async function savePhotoFile(filename: string, data: Buffer, contentType: string) {
  await bucket()
    .file(`${PHOTO_DIR}/${filename}`)
    .save(data, { resumable: false, contentType, metadata: { cacheControl: "private, max-age=31536000, immutable" } });
}

/** URL sementara ke Firebase Storage. Berlaku sampai akhir hari berikutnya, jadi URL sama sepanjang hari (bisa di-cache browser). */
export async function signedPhotoUrl(filename: string) {
  const day = 24 * 3600 * 1000;
  const expires = Math.floor(Date.now() / day) * day + 2 * day;
  const [url] = await bucket().file(`${PHOTO_DIR}/${filename}`).getSignedUrl({ action: "read", expires });
  return url;
}

/** Hitung ulang jumlah foto, thumbnail, dan foto terakhir sebuah seri. */
export function photoSummary(heatId: string): Partial<HeatDoc> {
  const photos = all("photos")
    .filter((p) => p.heatId === heatId)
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
