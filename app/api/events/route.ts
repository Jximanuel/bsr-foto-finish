import { NextResponse } from "next/server";
import { handler, requireSession } from "@/lib/api";
import { all } from "@/lib/store";

export const dynamic = "force-dynamic";

export const GET = handler(async () => {
  await requireSession();
  const heats = all("heats");
  return NextResponse.json(
    all("events")
      .sort((a, b) => a.no - b.no)
      .map((e) => {
        const c = { no_photo: 0, pending: 0, done: 0 };
        for (const h of heats) if (h.eventId === e._id) c[h.status]++;
        return { ...e, counts: { ...c, total: c.no_photo + c.pending + c.done } };
      })
  );
});
