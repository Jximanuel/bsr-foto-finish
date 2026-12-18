export function clock(d?: string | Date | null) {
  if (!d) return "";
  const x = typeof d === "string" ? new Date(d) : d;
  return x.toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit", second: "2-digit" });
}

export function shortDistance(name: string) {
  return name.replace(/\bMeter\b/i, "m");
}

export function heatLabel(h: { eventNo: number; eventName: string; heatNo: number; heatTotal: number }) {
  return `Acara ${h.eventNo} · ${shortDistance(h.eventName)} · Seri ${h.heatNo}/${h.heatTotal}`;
}
