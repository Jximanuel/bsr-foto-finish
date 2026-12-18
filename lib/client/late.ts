import { LATE_AFTER_MS } from "@/lib/constants";

/** "08.48" pada tanggal lomba -> Date. Kosong / format salah -> null. */
export function scheduledDate(scheduled?: string | null): Date | null {
  if (!scheduled) return null;
  const m = /^(\d{1,2})[.:](\d{2})$/.exec(scheduled.trim());
  if (!m) return null;
  const day = process.env.NEXT_PUBLIC_RACE_DATE || new Date().toISOString().slice(0, 10);
  const d = new Date(`${day}T${m[1].padStart(2, "0")}:${m[2]}:00`);
  return isNaN(d.getTime()) ? null : d;
}

export function isLate(h: { status: string; scheduled?: string | null }, now = Date.now()) {
  if (h.status !== "no_photo") return false;
  const d = scheduledDate(h.scheduled);
  return !!d && now - d.getTime() > LATE_AFTER_MS;
}
