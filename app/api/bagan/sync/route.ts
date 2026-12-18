import { NextResponse } from "next/server";
import { handler, requireSession } from "@/lib/api";
import { all } from "@/lib/store";
import { baganTick, pushHeatToBagan, syncFromBagan } from "@/lib/bagan";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const pendingCount = () => all("entries").filter((e) => e.baganPending).length;

/**
 * POST            → admin: kirim ulang semua yang tertunda lalu tarik data terbaru dari Bagan sekarang.
 * POST ?tick=1    → dipanggil otomatis oleh browser yang terbuka (tiap ±15 dtk); hanya jalan jika
 *                   sinkron terakhir sudah lewat BAGAN_SYNC_SECONDS (dikunci di Firestore, jadi tidak dobel).
 */
export const POST = handler(async (req: Request) => {
  const tick = new URL(req.url).searchParams.has("tick");
  await requireSession(tick ? undefined : ["admin"]);
  if (tick) {
    const r = await baganTick();
    return NextResponse.json({ ...r, pending: pendingCount() });
  }
  const ids = [...new Set(all("entries").filter((e) => e.baganPending).map((e) => e.heatId))];
  const pushed = [];
  for (const id of ids) pushed.push(await pushHeatToBagan(id));
  const pulled = await syncFromBagan({ quiet: true });
  return NextResponse.json({ ok: true, pushed, pulled, pending: pendingCount() });
});

export const GET = handler(async () => {
  await requireSession();
  return NextResponse.json({ pending: pendingCount() });
});
