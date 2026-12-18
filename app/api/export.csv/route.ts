import { handler, requireSession } from "@/lib/api";
import { all } from "@/lib/store";
import { STATUS_LABEL, type HeatStatus } from "@/lib/constants";

export const dynamic = "force-dynamic";

function cell(v: unknown) {
  const s = v === null || v === undefined ? "" : String(v);
  return `"${s.replace(/"/g, '""')}"`;
}

function jam(d?: string | null) {
  return d ? new Date(d).toLocaleTimeString("id-ID", { timeZone: "Asia/Jakarta", hour12: false }) : "";
}

/** Status semua seri. */
export const GET = handler(async () => {
  await requireSession(["admin"]);
  const heats = all("heats").sort((a, b) => a.order - b.order || a.eventNo - b.eventNo || a.heatNo - b.heatNo);
  const header = ["Acara", "Nama Acara", "Babak", "Seri", "Total Seri", "Jam Jadwal", "Status", "Jumlah Foto", "Foto Terakhir", "Diunggah Oleh", "Selesai Oleh", "Jam Selesai"];
  const lines = [header.map(cell).join(",")];
  for (const h of heats) {
    lines.push(
      [h.eventNo, h.eventName, h.round, h.heatNo, h.heatTotal, h.scheduled, STATUS_LABEL[h.status as HeatStatus], h.photoCount, jam(h.lastPhotoAt), h.lastPhotoBy, h.doneBy, jam(h.doneAt)]
        .map(cell)
        .join(",")
    );
  }
  return new Response("﻿" + lines.join("\r\n"), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="status-seri-bsr-2026.csv"`,
    },
  });
});
