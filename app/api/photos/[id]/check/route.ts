import { NextResponse } from "next/server";
import { handler, HttpError, isId, requireSession } from "@/lib/api";
import { get } from "@/lib/store";
import { checkPhoto, dismissPhoto } from "@/lib/ocr";

export const dynamic = "force-dynamic";
export const maxDuration = 60;
type Ctx = { params: Promise<{ id: string }> };

/** Baca foto lembar juri dengan model ML lalu cocokkan dengan seri tujuannya. */
export const POST = handler(async (req: Request, { params }: Ctx) => {
  await requireSession(["admin"]);
  const { id } = await params;
  if (!isId(id) || !get("photos", id)) throw new HttpError(404, "Foto tidak ditemukan");
  const ocr = await checkPhoto(id, new URL(req.url).origin);
  return NextResponse.json({ ocr });
});

/** Abaikan peringatan "data tidak sesuai" (admin sudah memastikan foto benar). */
export const PATCH = handler(async (_req: Request, { params }: Ctx) => {
  await requireSession(["admin"]);
  const { id } = await params;
  if (!isId(id) || !get("photos", id)) throw new HttpError(404, "Foto tidak ditemukan");
  await dismissPhoto(id);
  return NextResponse.json({ ok: true });
});
