import { NextResponse } from "next/server";
import { COOKIE, signSession } from "@/lib/auth";
import { cleanName, staffKey } from "@/lib/staff";
import { addLog, all, create, fresh } from "@/lib/store";
import { rpc } from "@/lib/supa";

const WINDOW_MS = 10 * 60_000;
const MAX_FAIL = 8;

/** Batasi tebak PIN: maks. 8 kali salah per IP per 10 menit (tercatat di database, berlaku di semua instance). */
async function failGate(ip: string, failed: boolean): Promise<boolean> {
  try {
    const key = `login-${ip.replace(/[^\w.:-]/g, "_").slice(0, 80)}`;
    return await rpc<boolean>("login_gate", { p_key: key, p_failed: failed, p_window_ms: WINDOW_MS, p_max: MAX_FAIL });
  } catch {
    return true;
  }
}

export async function POST(req: Request) {
  const { role, name, pin } = (await req.json().catch(() => ({}))) as { role?: string; name?: string; pin?: string };
  await fresh().catch(() => {});
  if (role !== "wasit" && role !== "admin") {
    return NextResponse.json({ error: "Pilih peran: wasit atau admin" }, { status: 400 });
  }
  const typed = cleanName(name);
  if (!typed) {
    return NextResponse.json({ error: "Isi nama Anda (2–40 huruf) sebagai penanda" }, { status: 400 });
  }
  const ip = (req.headers.get("x-forwarded-for") ?? "").split(",")[0].trim() || "local";
  if (!(await failGate(ip, false))) {
    return NextResponse.json({ error: "Terlalu banyak PIN salah. Coba lagi 10 menit lagi." }, { status: 429 });
  }
  const expected = role === "wasit" ? process.env.PIN_WASIT : process.env.PIN_ADMIN;
  if (!expected || String(pin ?? "").trim() !== expected) {
    await failGate(ip, true);
    await new Promise((r) => setTimeout(r, 600));
    return NextResponse.json({ error: "PIN salah" }, { status: 401 });
  }
  // Pakai ejaan yang sudah tercatat bila sama (tanpa beda huruf besar/kecil); nama baru otomatis masuk daftar Petugas
  const known = all("staff").find((x) => x.role === role && x.name.toLowerCase() === typed.toLowerCase());
  const who = known?.name ?? typed;
  try {
    if (!known) await create("staff", staffKey(role, who), { name: who, role, createdBy: "login", createdAt: new Date().toISOString() });
    await addLog("_petugas", who, "login", `Masuk sebagai ${role}`);
  } catch {}
  const token = await signSession({ role, name: who });
  const res = NextResponse.json({ ok: true, role, name: who });
  res.cookies.set(COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.COOKIE_SECURE === "true",
    path: "/",
    maxAge: 60 * 60 * 24 * 3,
  });
  return res;
}
