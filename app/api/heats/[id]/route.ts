import { NextResponse } from "next/server";
import { handler, HttpError, isId, requireSession } from "@/lib/api";
import { all, byOrder, get, logsOf } from "@/lib/store";

export const dynamic = "force-dynamic";
type Ctx = { params: Promise<{ id: string }> };

export const GET = handler(async (_req: Request, { params }: Ctx) => {
  await requireSession();
  const { id } = await params;
  const heat = isId(id) ? get("heats", id) : undefined;
  if (!heat) throw new HttpError(404, "Seri tidak ditemukan");
  const entries = all("entries").filter((e) => e.heatId === id).sort(byOrder);
  const photos = all("photos").filter((p) => p.heatId === id).sort((a, b) => (a.uploadedAt < b.uploadedAt ? -1 : 1));
  const siblings = all("heats")
    .filter((h) => h.eventId === heat.eventId)
    .sort((a, b) => a.heatNo - b.heatNo)
    .map((h) => ({ _id: h._id, heatNo: h.heatNo, status: h.status }));
  const logs = await logsOf(id);
  return NextResponse.json({ heat, event: get("events", heat.eventId) ?? null, entries, photos, logs, siblings });
});
