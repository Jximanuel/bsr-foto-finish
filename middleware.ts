import { NextResponse, type NextRequest } from "next/server";
import { COOKIE, verifySession } from "@/lib/auth";

export async function middleware(req: NextRequest) {
  const s = await verifySession(req.cookies.get(COOKIE)?.value);
  const p = req.nextUrl.pathname;
  if (!s) return NextResponse.redirect(new URL("/", req.url));
  if (p.startsWith("/admin") && s.role !== "admin") return NextResponse.redirect(new URL("/wasit", req.url));
  return NextResponse.next();
}

export const config = { matcher: ["/wasit/:path*", "/admin/:path*"] };
