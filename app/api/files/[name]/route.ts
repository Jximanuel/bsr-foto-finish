import { requireSession, HttpError } from "@/lib/api";
import { readPhoto } from "@/lib/photos";

export const dynamic = "force-dynamic";
type Ctx = { params: Promise<{ name: string }> };

/** Foto hanya untuk petugas yang sudah login. Nama file unik, jadi boleh di-cache lama di browser. */
export async function GET(_req: Request, { params }: Ctx) {
  try {
    await requireSession();
    const { name } = await params;
    if (!/^[\w.-]+$/.test(name) || name.includes("..")) throw new HttpError(400, "Nama file tidak valid");
    const f = await readPhoto(name);
    if (!f) throw new HttpError(404, "Foto tidak ditemukan");
    if ("url" in f) return new Response(null, { status: 302, headers: { Location: f.url, "Cache-Control": "private, max-age=3600" } });
    return new Response(new Uint8Array(f.data), {
      headers: { "Content-Type": f.contentType, "Cache-Control": "private, max-age=31536000, immutable" },
    });
  } catch (e) {
    const status = e instanceof HttpError ? e.status : 500;
    return new Response((e as Error).message, { status });
  }
}
