import { NextResponse } from "next/server";
import { COOKIE, signSession } from "@/lib/auth";
import { ADMIN_NAMES, WASIT_NAMES } from "@/lib/constants";
import { db } from "@/lib/firebase";

const WINDOW_MS = 10 * 60_000;
const MAX_FAIL = 8;

/** Batasi tebak PIN: maks. 8 kali salah per IP per 10 menit (tercatat di Firestore, berlaku di semua instance). */
async function failGate(ip: string, failed: boolean): Promise<boolean> {
  try {
    const ref = db().collection("meta").doc(`login-${ip.replace(/[^\w.:-]/g, "_").slice(0, 80)}`);
    return await db().runTransaction(async (tx) => {
      const now = Date.now();
      const cur = (await tx.get(ref)).data() as { n?: number; since?: number } | undefined;
      const fresh = !cur?.since || now - cur.since > WINDOW_MS;
      const n = fresh ? 0 : cur?.n ?? 0;
      if (failed) tx.set(ref, { n: n + 1, since: fresh ? now : cur!.since });
      return n < MAX_FAIL;
    });
  } catch {
    return true;
  }
}

export async function POST(req: Request) {
  const { role, name, pin } = (await req.json().catch(() => ({}))) as { role?: string; name?: string; pin?: string };
  const names = role === "wasit" ? WASIT_NAMES : role === "admin" ? ADMIN_NAMES : null;
  if (!names || !name || !names.includes(name)) {
    return NextResponse.json({ error: "Pilih peran dan nama" }, { status: 400 });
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
  const token = await signSession({ role: role as "wasit" | "admin", name });
  const res = NextResponse.json({ ok: true, role, name });
  res.cookies.set(COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.COOKIE_SECURE === "true",
    path: "/",
    maxAge: 60 * 60 * 24 * 3,
  });
  return res;
}
