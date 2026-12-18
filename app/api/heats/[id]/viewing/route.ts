import { NextResponse } from "next/server";
import { handler, HttpError, isId, requireSession } from "@/lib/api";
import { get, put } from "@/lib/store";
import { emit } from "@/lib/bus";

export const dynamic = "force-dynamic";
type Ctx = { params: Promise<{ id: string }> };

/** Body: { release?: boolean } — tanda "sedang dicek" (kedaluwarsa 150 detik, diperbarui tiap 60 detik). */
export const POST = handler(async (req: Request, { params }: Ctx) => {
  const s = await requireSession(["admin"]);
  const { id } = await params;
  const heat = isId(id) ? get("heats", id) : undefined;
  if (!heat) throw new HttpError(404, "Seri tidak ditemukan");
  const { release } = (await req.json().catch(() => ({}))) as { release?: boolean };
  if (release) {
    if (heat.viewingBy === s.name) {
      await put("heats", id, { viewingBy: null, viewingAt: null });
      await emit({ type: "heat.viewing", heatId: id, viewingBy: null });
    }
  } else {
    const changed = heat.viewingBy !== s.name;
    await put("heats", id, { viewingBy: s.name, viewingAt: new Date().toISOString() });
    if (changed) await emit({ type: "heat.viewing", heatId: id, viewingBy: s.name });
  }
  return NextResponse.json({ ok: true });
});
