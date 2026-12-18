/** Daftar nama petugas (diatur admin). Jika belum ada nama untuk suatu peran, dipakai nama bawaan. */
import { ADMIN_NAMES, WASIT_NAMES, type Role } from "./constants";
import { all } from "./store";

export function namesFor(role: Role): string[] {
  const list = all("staff")
    .filter((s) => s.role === role)
    .map((s) => s.name)
    .sort((a, b) => a.localeCompare(b, "id"));
  if (list.length) return list;
  return role === "wasit" ? WASIT_NAMES : ADMIN_NAMES;
}

/** Nama yang sudah tercatat (tanpa nama bawaan) — untuk saran di halaman login. */
export function registeredNames(role: Role): string[] {
  return all("staff")
    .filter((s) => s.role === role)
    .map((s) => s.name)
    .sort((a, b) => a.localeCompare(b, "id"));
}

export const staffKey = (role: Role, name: string) =>
  `s-${role}-${name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60) || "x"}`;

/** Nama: 2–40 huruf/angka/spasi/titik/apostrof/tanda hubung. */
export function cleanName(raw: unknown): string | null {
  const n = String(raw ?? "").replace(/\s+/g, " ").trim();
  if (n.length < 2 || n.length > 40) return null;
  if (!/^[\p{L}\p{N} .'’-]+$/u.test(n)) return null;
  return n;
}
