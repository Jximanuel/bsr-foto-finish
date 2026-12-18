import { NextResponse } from "next/server";
import { handler, HttpError, isId, requireSession } from "@/lib/api";
import { addLog, all, get, put } from "@/lib/store";
import { emit } from "@/lib/bus";
import { refreshHeatPhotos } from "@/lib/photos";
import { syncHeatWarn } from "@/lib/ocr";

export const dynamic = "force-dynamic";
type Ctx = { params: Promise<{ id: string }> };

/** Admin menolak foto dan meminta wasit mengirim ulang foto seri ini. Body: { reason? } */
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

  await put("photos", id, { rejected: true, rejectedBy: s.name, rejectedAt: now });
  const left = all("photos").filter((p) => p.heatId === heat._id && !p.rejected).length;
  await refreshHeatPhotos(heat._id, {
    status: left ? "pending" : "no_photo",
    doneBy: null,
    doneAt: null,
    resendRequest: { by: s.name, at: now, reason, photoId: id, from: photo.uploadedBy },
  });
  await syncHeatWarn(heat._id);
  await addLog(heat._id, s.name, "resend", `Minta foto ulang: ${reason}`);
  await emit({ type: "heat.updated", heatId: heat._id, status: left ? "pending" : "no_photo", by: s.name });
  return NextResponse.json({ ok: true });
});

/** Batalkan permintaan (foto ternyata benar). */
export const DELETE = handler(async (_req: Request, { params }: Ctx) => {
  const s = await requireSession(["admin"]);
  const { id } = await params;
  const photo = isId(id) ? get("photos", id) : undefined;
  if (!photo) throw new HttpError(404, "Foto tidak ditemukan");
  await put("photos", id, { rejected: false, rejectedBy: null, rejectedAt: null });
  await refreshHeatPhotos(photo.heatId, { status: "pending", resendRequest: null });
  await syncHeatWarn(photo.heatId);
  await addLog(photo.heatId, s.name, "resend", "Permintaan foto ulang dibatalkan");
  await emit({ type: "heat.updated", heatId: photo.heatId, status: "pending", by: s.name });
  return NextResponse.json({ ok: true });
});
