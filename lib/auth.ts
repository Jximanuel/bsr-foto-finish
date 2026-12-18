import { SignJWT, jwtVerify } from "jose";
import type { Role } from "./constants";

export const COOKIE = "bsr_session";

export interface Session {
  role: Role;
  name: string;
}

function key() {
  const s = process.env.SESSION_SECRET;
  if (!s || s.length < 16) throw new Error("SESSION_SECRET belum diatur / terlalu pendek");
  return new TextEncoder().encode(s);
}

export async function signSession(s: Session): Promise<string> {
  return new SignJWT({ role: s.role, name: s.name })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("3d")
    .sign(key());
}

export async function verifySession(token: string | undefined): Promise<Session | null> {
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, key());
    if ((payload.role === "wasit" || payload.role === "admin") && typeof payload.name === "string") {
      return { role: payload.role, name: payload.name };
    }
  } catch {}
  return null;
}
