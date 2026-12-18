import { NextResponse } from "next/server";
import { handler, HttpError, isId, requireSession } from "@/lib/api";
import { addLog, get, put } from "@/lib/store";
import { emit } from "@/lib/bus";

export const dynamic = "force-dynamic";
type Ctx = { params: Promise<{ id: string }> };

/** Batalkan permintaan foto ulang untuk seri ini. */
export const DELETE = handler(async (_req: Request, { params }: Ctx) => {
  const s = await requireSession(["admin"]);
  const { id } = await params;
  const heat = isId(id) ? get("heats", id) : undefined;
  if (!heat) throw new HttpError(404, "Seri tidak ditemukan");
  if (!heat.resendRequest) return NextResponse.json({ ok: true });
  await put("heats", id, { resendRequest: null });
  await addLog(id, s.name, "resend", "Permintaan foto ulang dibatalkan");
  await emit({ type: "heat.updated", heatId: id, by: s.name });
  return NextResponse.json({ ok: true });
});
