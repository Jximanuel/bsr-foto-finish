import { requireSession, HttpError } from "@/lib/api";
import { signedPhotoUrl } from "@/lib/photos";

export const dynamic = "force-dynamic";
type Ctx = { params: Promise<{ name: string }> };

/** Foto hanya untuk yang sudah login: dialihkan ke URL bertanda tangan Firebase Storage. */
export async function GET(_req: Request, { params }: Ctx) {
  try {
    await requireSession();
    const { name } = await params;
    if (!/^[\w.-]+$/.test(name) || name.includes("..")) throw new HttpError(400, "Nama file tidak valid");
    const url = await signedPhotoUrl(name);
    return new Response(null, { status: 302, headers: { Location: url, "Cache-Control": "private, max-age=3600" } });
  } catch (e) {
    const status = e instanceof HttpError ? e.status : 500;
    return new Response((e as Error).message, { status });
  }
}
