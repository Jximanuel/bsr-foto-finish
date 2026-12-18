/**
 * Kecilkan foto di server (berlaku untuk semua perangkat, bukan hanya HP):
 * putar sesuai EXIF, sisi terpanjang ≤1280 px, JPEG ±72%. Foto yang sudah kecil tidak diperbesar.
 */
import sharp from "sharp";

export const MAX_SIDE = 1280;

export async function shrinkPhoto(input: Buffer): Promise<{ data: Buffer; width: number; height: number } | null> {
  try {
    const { data, info } = await sharp(input, { failOn: "none" })
      .rotate()
      .resize(MAX_SIDE, MAX_SIDE, { fit: "inside", withoutEnlargement: true })
      .jpeg({ quality: 72, mozjpeg: true })
      .toBuffer({ resolveWithObject: true });
    return { data, width: info.width, height: info.height };
  } catch (e) {
    console.warn("[foto] gagal dikecilkan, simpan asli:", (e as Error).message);
    return null;
  }
}
