/**
 * Aturan waktu: BAKU, TANPA PEMBULATAN.
 * timeCs = bilangan bulat seperseratus detik. Tidak ada Math.round / toFixed / parseFloat.
 */

export const TIME_PATTERN = /^(?:(\d{1,2}):)?(\d{1,2})[.,](\d{2})$/;

export type ParseResult = { ok: true; cs: number; raw: string } | { ok: false; error: string };

export function parseTime(input: string): ParseResult {
  const raw = (input ?? "").trim();
  if (!raw) return { ok: false, error: "Waktu kosong" };
  const m = TIME_PATTERN.exec(raw);
  if (!m) {
    if (/^(\d{1,2}:)?\d+$/.test(raw)) return { ok: false, error: "Wajib 2 desimal (mis. 13,00)" };
    if (/^(\d{1,2}:)?\d+[.,]\d$/.test(raw)) return { ok: false, error: "Wajib 2 desimal (mis. 12,90)" };
    if (/^(\d{1,2}:)?\d+[.,]\d{3,}$/.test(raw)) return { ok: false, error: "Lebih dari 2 desimal" };
    return { ok: false, error: "Format salah (contoh 12,98 atau 2:31,45)" };
  }
  const hasMin = m[1] !== undefined;
  const min = hasMin ? Number(m[1]) : 0;
  const sec = Number(m[2]);
  const cc = Number(m[3]);
  if (hasMin && sec >= 60) return { ok: false, error: "Detik harus di bawah 60" };
  return { ok: true, cs: (min * 60 + sec) * 100 + cc, raw };
}

const pad2 = (n: number) => (n < 10 ? `0${n}` : `${n}`);

/** 1298 -> "12,98"; 15145 -> "2:31,45" */
export function formatTime(cs: number | null | undefined): string {
  if (cs === null || cs === undefined || !Number.isInteger(cs) || cs < 0) return "";
  const cc = cs % 100;
  const totalSec = (cs - cc) / 100;
  if (totalSec < 60) return `${totalSec},${pad2(cc)}`;
  const s = totalSec % 60;
  return `${(totalSec - s) / 60}:${pad2(s)},${pad2(cc)}`;
}

/** Tampilan waktu dari teks tersimpan (bisa berasal dari Bagan, mis. "8.45"). Tidak pernah membulatkan. */
export function displayTime(raw: string | null | undefined): string {
  if (!raw) return "";
  const p = parseTime(raw);
  return p.ok ? formatTime(p.cs) : raw;
}

/** Format yang dipakai Bagan: titik sebagai pemisah desimal ("12.98", "2:31.45"). */
export function toBaganTime(raw: string): string {
  return raw.trim().replace(",", ".");
}

export const REMARKS = ["DNS", "DNF", "DQ"] as const;
