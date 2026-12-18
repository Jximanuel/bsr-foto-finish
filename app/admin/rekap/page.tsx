"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useLive } from "@/lib/client/live";
import type { EventT, HeatT } from "@/lib/client/types";
import { shortDistance } from "@/lib/client/format";
import { isLate } from "@/lib/client/late";

interface RekapItem {
  event: EventT;
  counts: { no_photo: number; pending: number; done: number; total: number };
  heats: HeatT[];
}

const CHIP = {
  no_photo: "bg-white text-ink-500 border-ink-200",
  pending: "bg-amber-300 text-amber-950 border-amber-400",
  done: "bg-emerald-500 text-white border-emerald-600",
  late: "bg-red-500 text-white border-red-600",
};

export default function RekapPage() {
  const { data } = useLive<RekapItem[]>("/api/rekap");
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 15000);
    return () => clearInterval(t);
  }, []);

  const totals = (data ?? []).reduce(
    (a, r) => ({ total: a.total + r.counts.total, done: a.done + r.counts.done, pending: a.pending + r.counts.pending, no_photo: a.no_photo + r.counts.no_photo }),
    { total: 0, done: 0, pending: 0, no_photo: 0 }
  );

  return (
    <main className="mx-auto max-w-[1600px] px-5 py-4">
      <div className="mb-4 flex flex-wrap items-center gap-6">
        <h1 className="font-display text-3xl font-bold uppercase tracking-wide">Papan status seri</h1>
        <div className="min-w-[320px] flex-1">
          <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
            <span className="font-display text-3xl font-bold text-emerald-600 tabular">
              {totals.done}
              <span className="text-xl text-ink-300">/{totals.total}</span>
            </span>
            <span className="font-semibold text-emerald-700">selesai</span>
            <span className="text-amber-700">{totals.pending} menunggu dicek</span>
            <span className="text-ink-500">{totals.no_photo} belum ada foto</span>
          </div>
          <div className="mt-1.5 flex h-2.5 overflow-hidden rounded-full bg-ink-100">
            <div className="bg-emerald-500 transition-all" style={{ width: `${totals.total ? (totals.done / totals.total) * 100 : 0}%` }} />
            <div className="bg-amber-400 transition-all" style={{ width: `${totals.total ? (totals.pending / totals.total) * 100 : 0}%` }} />
          </div>
        </div>
        <div className="ml-auto flex gap-3 text-sm">
          <Legend cls={CHIP.no_photo} label="Belum ada foto" />
          <Legend cls={CHIP.pending} label="Menunggu" />
          <Legend cls={CHIP.done} label="Selesai" />
          <Legend cls={CHIP.late} label="Terlambat" />
        </div>
      </div>
      {!data && <div className="py-16 text-center text-ink-400">Memuat…</div>}
      <div className="card divide-y divide-ink-50 overflow-hidden">
        {data?.map((r) => {
          const c = r.counts;
          const all = c.total > 0 && c.done === c.total;
          return (
            <div key={r.event._id} className={`flex flex-wrap items-center gap-3 px-4 py-2.5 ${all ? "bg-emerald-50/50" : ""}`}>
              <div className="w-72 shrink-0">
                <div className="font-bold">
                  Acara {r.event.no} · {shortDistance(r.event.name)}
                </div>
                <div className="text-sm text-ink-500">
                  {r.event.round} {r.event.scheduled && `· ${r.event.scheduled}`} ·{" "}
                  <span className={all ? "font-semibold text-emerald-700" : ""}>
                    {c.done}/{c.total} selesai
                  </span>
                </div>
              </div>
              <div className="flex flex-1 flex-wrap gap-1.5">
                {r.heats.map((h) => {
                  const late = isLate(h, now);
                  return (
                    <Link
                      key={h._id}
                      href={`/admin/seri/${h._id}`}
                      title={`Seri ${h.heatNo}/${h.heatTotal} · ${h.scheduled}${h.doneBy ? ` · selesai oleh ${h.doneBy}` : ""}`}
                      className={`flex h-10 min-w-10 items-center justify-center rounded-lg border px-2 font-bold font-display text-lg hover:ring-2 hover:ring-track-400 ${CHIP[late ? "late" : h.status]}`}
                    >
                      {h.status === "done" ? `✓${h.heatNo}` : h.heatNo}
                    </Link>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </main>
  );
}

function Legend({ cls, label }: { cls: string; label: string }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <span className={`inline-block h-4 w-4 rounded border ${cls}`} />
      {label}
    </span>
  );
}
