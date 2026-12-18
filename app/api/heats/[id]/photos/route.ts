import { after, NextResponse } from "next/server";
import { randomUUID } from "crypto";
import { handler, HttpError, isId, requireSession } from "@/lib/api";
import { addLog, all, create, get, write } from "@/lib/store";
import { emit } from "@/lib/bus";
import { deletePhotoFile, refreshHeatPhotos, savePhotoFile } from "@/lib/photos";
import { shrinkPhoto } from "@/lib/shrink";
import { checkPhoto } from "@/lib/ocr";

export const dynamic = "force-dynamic";
export const maxDuration = 60;
type Ctx = { params: Promise<{ id: string }> };

const MAX_BYTES = 4 * 1024 * 1024; // batas body Vercel 4,5 MB; HP sudah mengecilkan foto ke ≤1280 px, ±250 KB
const EXT: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/heic": "heic" };

export const POST = handler(async (req: Request, { params }: Ctx) => {
  const s = await requireSession();
  const { id } = await params;
  const heat = isId(id) ? get("heats", id) : undefined;
  if (!heat) throw new HttpError(404, "Seri tidak ditemukan");

  const form = await req.formData();
  const file = form.get("file");
  if (!(file instanceof File)) throw new HttpError(400, "File foto tidak ada");
  if (file.size > MAX_BYTES) throw new HttpError(413, "Foto terlalu besar (maks. 4 MB)");
  const ext = EXT[file.type];
  if (!ext) throw new HttpError(415, "Format foto tidak didukung");
  // Admin mengganti foto: foto lama dihapus setelah foto baru tersimpan
  const replaceId = String(form.get("replace") ?? "");
  const old = replaceId ? get("photos", replaceId) : undefined;
  if (replaceId && s.role !== "admin") throw new HttpError(403, "Hanya admin yang bisa mengganti foto");
  if (replaceId && (!old || old.heatId !== id)) throw new HttpError(404, "Foto yang diganti tidak ditemukan");
  const clientId = String(form.get("clientId") ?? "").replace(/[^\w-]/g, "").slice(0, 64) || null;
  const photoId = clientId ? `c-${clientId}` : `p-${randomUUID()}`;

  // Unggah ulang dari antrean offline: jangan simpan dobel.
  const dup = get("photos", photoId);
  if (dup) return NextResponse.json({ photo: dup, duplicate: true });

  // Selalu dikecilkan lagi di server (laptop/browser lain tidak mengompres seperti HP).
  const original = Buffer.from(await file.arrayBuffer());
  const small = await shrinkPhoto(original);
  const data = small?.data ?? original;
  const finalExt = small ? "jpg" : ext;
  const filename = `${heat.eventNo}-${heat.heatNo}-${Date.now()}-${randomUUID().slice(0, 8)}.${finalExt}`;
  await savePhotoFile(filename, data, small ? "image/jpeg" : file.type);

  const photo = {
    heatId: id,
    url: `/api/files/${filename}`,
    filename,
    width: small?.width ?? (Number(form.get("width")) || null),
    height: small?.height ?? (Number(form.get("height")) || null),
    size: data.length,
    clientId,
    uploadedBy: s.name,
    uploadedAt: new Date().toISOString(),
  };
  if (!(await create("photos", photoId, photo))) {
    return NextResponse.json({ photo: get("photos", photoId) ?? { ...photo, _id: photoId }, duplicate: true });
  }

  if (old) {
    await write([{ coll: "photos", id: old._id, del: true }]);
    await deletePhotoFile(old.filename);
  }
  const wasDone = heat.status === "done";
  const wasResend = !!heat.resendRequest;
  await refreshHeatPhotos(id, {
    status: "pending",
    lastPhotoAt: photo.uploadedAt,
    lastPhotoBy: s.name,
    resendRequest: null,
    ...(wasDone ? { extraPhoto: true, doneBy: null, doneAt: null } : {}),
  });
  await addLog(
    id,
    s.name,
    old ? "replace" : "upload",
    old ? `Foto ${old.filename} (dari ${old.uploadedBy}) diganti dengan ${filename}` : wasResend ? `${filename} (foto ulang)` : wasDone ? `${filename} (foto tambahan)` : filename
  );

  const label = `Acara ${heat.eventNo} · ${heat.eventName} · Seri ${heat.heatNo}/${heat.heatTotal}`;
  await emit({ type: "photo.added", heatId: id, by: s.name, label }, { type: "heat.updated", heatId: id, status: "pending", by: s.name });
  // Setelah balasan terkirim: model ML membaca lembar juri dan mengecek kesesuaian seri.
  const origin = new URL(req.url).origin;
  after(() => checkPhoto(photoId, origin).catch((e) => console.warn("[ocr]", (e as Error).message)));
  return NextResponse.json({ photo: { ...photo, _id: photoId }, count: all("photos").filter((p) => p.heatId === id).length });
});
