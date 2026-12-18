import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { COOKIE, verifySession } from "@/lib/auth";

export async function GET() {
  const s = await verifySession((await cookies()).get(COOKIE)?.value);
  if (!s) return NextResponse.json({ error: "Belum login" }, { status: 401 });
  return NextResponse.json(s);
}
