import { NextResponse } from "next/server";
import { handler, HttpError, isId, requireSession } from "@/lib/api";
import { addLog, get, put } from "@/lib/store";
import { emit } from "@/lib/bus";

export const dynamic = "force-dynamic";
type Ctx = { params: Promise<{ id: string }> };

/** Body: { done: boolean } — tandai selesai atau batalkan. */
export const POST = handler(async (req: Request, { params }: Ctx) => {
  const s = await requireSession(["admin"]);
  const { id } = await params;
  const heat = isId(id) ? get("heats", id) : undefined;
  if (!heat) throw new HttpError(404, "Seri tidak ditemukan");
  const { done } = (await req.json().catch(() => ({ done: true }))) as { done?: boolean };

  if (done !== false) {
    if (heat.status === "done") return NextResponse.json({ heat, already: true });
    await put("heats", id, { status: "done", doneBy: s.name, doneAt: new Date().toISOString(), extraPhoto: false });
    await addLog(id, s.name, "mark_done", "Tandai selesai");
  } else {
    await put("heats", id, { status: heat.photoCount > 0 ? "pending" : "no_photo", doneBy: null, doneAt: null });
    await addLog(id, s.name, "undo_done", "Batalkan selesai");
  }
  const fresh = get("heats", id)!;
  await emit({ type: "heat.updated", heatId: id, status: fresh.status, by: s.name });
  return NextResponse.json({ heat: fresh });
});
