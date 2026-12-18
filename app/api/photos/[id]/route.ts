import { after, NextResponse } from "next/server";
import { handler, HttpError, isId, requireSession } from "@/lib/api";
import { addLog, get, put } from "@/lib/store";
import { emit } from "@/lib/bus";
import { refreshHeatPhotos } from "@/lib/photos";
import { checkPhoto, recheckPhoto, syncHeatWarn } from "@/lib/ocr";

export const dynamic = "force-dynamic";
type Ctx = { params: Promise<{ id: string }> };

/** Pindahkan foto ke seri lain. Body: { heatId } */
export const PATCH = handler(async (req: Request, { params }: Ctx) => {
  const s = await requireSession(["admin"]);
  const { id } = await params;
  const { heatId } = (await req.json()) as { heatId?: string };
  if (!isId(id) || !heatId || !isId(heatId)) throw new HttpError(400, "Data tidak valid");
  const photo = get("photos", id);
  if (!photo) throw new HttpError(404, "Foto tidak ditemukan");
  const to = get("heats", heatId);
  if (!to) throw new HttpError(404, "Seri tujuan tidak ditemukan");
  if (photo.heatId === heatId) return NextResponse.json({ ok: true });
  const from = get("heats", photo.heatId);

  await put("photos", id, { heatId });
  await recheckPhoto(id); // cocokkan ulang hasil baca lembar dengan seri barunya
  const fromLabel = from ? `Acara ${from.eventNo} Seri ${from.heatNo}/${from.heatTotal}` : "?";
  const toLabel = `Acara ${to.eventNo} Seri ${to.heatNo}/${to.heatTotal}`;
  if (from) {
    await refreshHeatPhotos(from._id);
    await syncHeatWarn(from._id);
    await addLog(from._id, s.name, "move_photo", `${photo.filename} dipindah ke ${toLabel}`);
  }
  const wasDone = to.status === "done";
  await refreshHeatPhotos(heatId, {
    status: "pending",
    lastPhotoAt: new Date().toISOString(),
    ...(wasDone ? { extraPhoto: true, doneBy: null, doneAt: null } : {}),
  });
  await addLog(heatId, s.name, "move_photo", `${photo.filename} dipindah dari ${fromLabel}`);
  await emit(
    ...(from ? [{ type: "heat.updated" as const, heatId: from._id, by: s.name }] : []),
    { type: "photo.added", heatId, by: s.name, label: toLabel },
    { type: "heat.updated", heatId, by: s.name }
  );
  // Model ML membaca ulang foto untuk seri barunya
  const origin = new URL(req.url).origin;
  after(() => checkPhoto(id, origin).catch((e) => console.warn("[ocr]", (e as Error).message)));
  return NextResponse.json({ ok: true });
});
