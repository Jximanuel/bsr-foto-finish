import { NextResponse } from "next/server";
import { handler, requireSession } from "@/lib/api";
import { get } from "@/lib/store";
import { sb } from "@/lib/supa";

export const dynamic = "force-dynamic";

/** Riwayat semua aktivitas petugas (terbaru dulu). ?actor= untuk satu nama. */
export const GET = handler(async (req: Request) => {
  await requireSession(["admin"]);
  const url = new URL(req.url);
  const limit = Math.min(500, Math.max(1, Number(url.searchParams.get("limit")) || 300));
  let q = sb().from("logs").select("id, heat_id, actor, action, detail, at").order("at", { ascending: false }).limit(limit);
  const actor = url.searchParams.get("actor");
  if (actor) q = q.eq("actor", actor.slice(0, 60));
  const { data, error } = await q;
  if (error) throw new Error(error.message);
  return NextResponse.json(
    (data ?? []).map((r) => {
      const h = get("heats", r.heat_id);
      return {
        _id: String(r.id),
        heatId: h ? r.heat_id : null,
        heatLabel: h ? `Acara ${h.eventNo} · ${h.eventName} · Seri ${h.heatNo}/${h.heatTotal}` : r.heat_id === "_petugas" ? "Daftar petugas" : r.heat_id,
        actor: r.actor,
        action: r.action,
        detail: r.detail,
        at: r.at,
      };
    })
  );
});
