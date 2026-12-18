import { NextResponse } from "next/server";
import { handler, requireSession } from "@/lib/api";
import { all } from "@/lib/store";

export const dynamic = "force-dynamic";

export const GET = handler(async (req: Request) => {
  await requireSession();
  const url = new URL(req.url);
  let heats = all("heats");
  const status = url.searchParams.get("status");
  if (status && ["no_photo", "pending", "done"].includes(status)) heats = heats.filter((h) => h.status === status);
  const eventNo = url.searchParams.get("event");
  if (eventNo && /^\d+$/.test(eventNo)) heats = heats.filter((h) => h.eventNo === Number(eventNo));

  const q = (url.searchParams.get("q") ?? "").trim().toLowerCase();
  if (q) {
    const has = (s?: string | null) => !!s && s.toLowerCase().includes(q);
    const hit = new Set(
      all("entries")
        .filter((e) => e.bib === q || has(e.name) || has(e.club) || e.teamMembers?.some((m) => m.bib === q || has(m.name)))
        .map((e) => e.heatId)
    );
    heats = heats.filter((h) => hit.has(h._id) || has(h.eventName) || (/^\d+$/.test(q) && h.eventNo === Number(q)));
  }
  heats.sort((a, b) => a.order - b.order || a.eventNo - b.eventNo || a.heatNo - b.heatNo);
  return NextResponse.json(heats);
});
