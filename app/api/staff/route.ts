import { NextResponse } from "next/server";
import { handler, HttpError, isId, requireSession } from "@/lib/api";
import { addLog, all, get, write } from "@/lib/store";
import { cleanName, namesFor, registeredNames, staffKey } from "@/lib/staff";

export const dynamic = "force-dynamic";

/** Nama petugas untuk halaman login (tanpa login). ?full=1 (admin) → lengkap dengan id. */
export const GET = handler(async (req: Request) => {
  if (new URL(req.url).searchParams.get("full")) {
    await requireSession(["admin"]);
    const list = all("staff").sort((a, b) => a.role.localeCompare(b.role) || a.name.localeCompare(b.name, "id"));
    return NextResponse.json({ staff: list, wasit: namesFor("wasit"), admin: namesFor("admin") });
  }
  return NextResponse.json({ wasit: registeredNames("wasit"), admin: registeredNames("admin") });
});

/** Tambah nama petugas. Body: { name, role } */
export const POST = handler(async (req: Request) => {
  const s = await requireSession(["admin"]);
  const body = (await req.json().catch(() => ({}))) as { name?: string; role?: string };
  const role = body.role === "admin" ? "admin" : body.role === "wasit" ? "wasit" : null;
  const name = cleanName(body.name);
  if (!role) throw new HttpError(400, "Pilih peran: wasit atau admin");
  if (!name) throw new HttpError(400, "Nama 2–40 karakter (huruf, angka, spasi, titik, tanda hubung)");
  if (all("staff").some((x) => x.role === role && x.name.toLowerCase() === name.toLowerCase())) {
    throw new HttpError(409, `${name} sudah ada di daftar ${role}`);
  }
  const id = staffKey(role, name);
  await write([{ coll: "staff", id, set: { name, role, createdBy: s.name, createdAt: new Date().toISOString() }, replace: true }]);
  await addLog("_petugas", s.name, "staff_add", `Tambah ${role}: ${name}`);
  return NextResponse.json({ ok: true, id });
});

/** Hapus nama petugas. ?id= */
export const DELETE = handler(async (req: Request) => {
  const s = await requireSession(["admin"]);
  const id = new URL(req.url).searchParams.get("id") ?? "";
  const doc = isId(id) ? get("staff", id) : undefined;
  if (!doc) throw new HttpError(404, "Nama tidak ditemukan");
  if (doc.role === "admin" && all("staff").filter((x) => x.role === "admin").length === 1) {
    throw new HttpError(400, "Harus ada minimal satu nama admin");
  }
  await write([{ coll: "staff", id, del: true }]);
  await addLog("_petugas", s.name, "staff_del", `Hapus ${doc.role}: ${doc.name}`);
  return NextResponse.json({ ok: true });
});
