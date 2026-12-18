import { NextResponse } from "next/server";
import { handler, requireSession } from "@/lib/api";
import { all } from "@/lib/store";

export const dynamic = "force-dynamic";

/** Daftar seri yang harus difoto ulang oleh wasit (permintaan dari admin). */
export const GET = handler(async () => {
  await requireSession();
  const list = all("heats")
    .filter((h) => h.resendRequest)
    .sort((a, b) => (a.resendRequest!.at < b.resendRequest!.at ? -1 : 1))
    .map((h) => ({
      heatId: h._id,
      eventNo: h.eventNo,
      eventName: h.eventName,
      heatNo: h.heatNo,
      heatTotal: h.heatTotal,
      scheduled: h.scheduled,
      ...h.resendRequest!,
    }));
  return NextResponse.json(list);
});
