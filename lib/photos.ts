/**
 * Penyimpanan file foto di Firebase.
 *  - PHOTO_BACKEND=firestore (bawaan): foto dipotong ≤700 KB per dokumen di koleksi `photoData`.
 *    Jalan di paket gratis Spark (1 GB), cukup untuk ±1.500 foto finish yang sudah dikecilkan di HP.
 *  - PHOTO_BACKEND=storage: Firebase Storage (butuh paket Blaze).
 */
import { db, bucket } from "./firebase";
import { all, get, put, type HeatDoc } from "./store";

export const PHOTO_DIR = "foto-finish";
const CHUNK = 700_000;
const useStorage = () => process.env.PHOTO_BACKEND === "storage";

export async function savePhotoFile(filename: string, data: Buffer, contentType: string) {
  if (useStorage()) {
    await bucket()
      .file(`${PHOTO_DIR}/${filename}`)
      .save(data, { resumable: false, contentType, metadata: { cacheControl: "private, max-age=31536000, immutable" } });
    return;
  }
  const n = Math.max(1, Math.ceil(data.length / CHUNK));
  const b = db().batch();
  for (let i = 0; i < n; i++) {
    const part = data.subarray(i * CHUNK, (i + 1) * CHUNK);
    const id = i === 0 ? filename : `${filename}~${i}`;
    b.set(db().collection("photoData").doc(id), i === 0 ? { n, contentType, size: data.length, data: part } : { data: part });
  }
  await b.commit();
}

/** Isi file foto, atau URL bertanda tangan jika memakai Storage. */
export async function readPhoto(filename: string): Promise<{ url: string } | { data: Buffer; contentType: string } | null> {
  if (useStorage()) {
    const day = 24 * 3600 * 1000;
    const expires = Math.floor(Date.now() / day) * day + 2 * day; // URL sama sepanjang hari → bisa di-cache
    const [url] = await bucket().file(`${PHOTO_DIR}/${filename}`).getSignedUrl({ action: "read", expires });
    return { url };
  }
  const col = db().collection("photoData");
  const first = await col.doc(filename).get();
  if (!first.exists) return null;
  const head = first.data() as { n: number; contentType: string; data: Buffer };
  const parts = [Buffer.from(head.data)];
  if (head.n > 1) {
    const rest = await db().getAll(...Array.from({ length: head.n - 1 }, (_, i) => col.doc(`${filename}~${i + 1}`)));
    for (const d of rest) parts.push(Buffer.from((d.data() as { data: Buffer }).data));
  }
  return { data: Buffer.concat(parts), contentType: head.contentType };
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
