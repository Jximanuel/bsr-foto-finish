import { NextResponse } from "next/server";
import { handler, HttpError, isId, requireSession } from "@/lib/api";
import { addLog, all, get, write } from "@/lib/store";
import { emit } from "@/lib/bus";
import { deletePhotoFile, refreshHeatPhotos } from "@/lib/photos";
import { syncHeatWarn } from "@/lib/ocr";

export const dynamic = "force-dynamic";
type Ctx = { params: Promise<{ id: string }> };

/**
 * Admin menolak foto: foto DIHAPUS dari database dan penyimpanan, lalu wasit diminta mengirim ulang.
 * Body: { reason? }
 */
export const POST = handler(async (req: Request, { params }: Ctx) => {
  const s = await requireSession(["admin"]);
  const { id } = await params;
  const photo = isId(id) ? get("photos", id) : undefined;
  if (!photo) throw new HttpError(404, "Foto tidak ditemukan");
  const heat = get("heats", photo.heatId);
  if (!heat) throw new HttpError(404, "Seri tidak ditemukan");
  const body = (await req.json().catch(() => ({}))) as { reason?: string };
  const reason = String(body.reason ?? "").trim().slice(0, 200) || "Foto tidak sesuai dengan seri ini";
  const now = new Date().toISOString();

  await write([{ coll: "photos", id, del: true }]);
  await deletePhotoFile(photo.filename);
  const left = all("photos").filter((p) => p.heatId === heat._id).length;
  await refreshHeatPhotos(heat._id, {
    status: left ? "pending" : "no_photo",
    doneBy: null,
    doneAt: null,
    resendRequest: { by: s.name, at: now, reason, photoId: id, filename: photo.filename, from: photo.uploadedBy },
  });
  await syncHeatWarn(heat._id);
  await addLog(heat._id, s.name, "resend", `Foto dari ${photo.uploadedBy} ditolak & dihapus (${photo.filename}). Minta foto ulang: ${reason}`);
  await emit({ type: "heat.updated", heatId: heat._id, status: left ? "pending" : "no_photo", by: s.name });
  return NextResponse.json({ ok: true });
});
