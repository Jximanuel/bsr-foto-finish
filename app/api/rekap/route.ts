import { NextResponse } from "next/server";
import { handler, requireSession } from "@/lib/api";
import { all } from "@/lib/store";

export const dynamic = "force-dynamic";

/** Papan status: semua acara beserta status tiap seri. */
export const GET = handler(async () => {
  await requireSession(["admin"]);
  const heats = all("heats").sort((a, b) => a.heatNo - b.heatNo);
  const out = all("events")
    .sort((a, b) => a.no - b.no)
    .map((ev) => {
      const evHeats = heats
        .filter((h) => h.eventId === ev._id)
        .map(({ _id, eventId, heatNo, heatTotal, scheduled, status, photoCount, doneBy }) => ({ _id, eventId, heatNo, heatTotal, scheduled, status, photoCount, doneBy }));
      const counts = { no_photo: 0, pending: 0, done: 0, total: evHeats.length };
      for (const h of evHeats) counts[h.status]++;
      return { event: ev, counts, heats: evHeats };
    });
  return NextResponse.json(out);
});
