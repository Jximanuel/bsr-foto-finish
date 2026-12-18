import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { COOKIE, verifySession, type Session } from "./auth";
import { fresh } from "./store";
import type { Role } from "./constants";

export class HttpError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

export async function requireSession(roles?: Role[]): Promise<Session> {
  const store = await cookies();
  const s = await verifySession(store.get(COOKIE)?.value);
  if (!s) throw new HttpError(401, "Sesi berakhir, silakan login ulang");
  if (roles && !roles.includes(s.role)) throw new HttpError(403, "Tidak punya akses");
  return s;
}

/** Bungkus handler: muat perubahan data terbaru + penanganan error JSON. */
export function handler<A extends unknown[]>(fn: (...args: A) => Promise<Response>) {
  return async (...args: A): Promise<Response> => {
    try {
      await fresh();
      return await fn(...args);
    } catch (e) {
      if (e instanceof HttpError) return NextResponse.json({ error: e.message }, { status: e.status });
      console.error(e);
      return NextResponse.json({ error: (e as Error).message || "Kesalahan server" }, { status: 500 });
    }
  };
}

export { isId } from "./store";
