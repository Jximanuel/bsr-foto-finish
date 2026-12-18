"use client";
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useBaganTick, useLive } from "@/lib/client/live";
import { BrandMark, LaneStripe } from "@/components/Brand";
import type { EventT, HeatT, Me } from "@/lib/client/types";
import { ConnDot, LogoutButton, STATUS_DOT } from "@/components/ui";
import { UploadQueueBar } from "@/components/UploadQueueBar";
import { isLate } from "@/lib/client/late";
import { shortDistance } from "@/lib/client/format";

export default function WasitHome() {
  const { data: me } = useLive<Me>("/api/auth/me", { refreshInterval: 0 });
  const { data: events } = useLive<EventT[]>("/api/events");
  const [eventNo, setEventNo] = useState<number | null>(null);
  const { data: heats } = useLive<HeatT[]>(eventNo ? `/api/heats?event=${eventNo}` : null);
  const [, tick] = useState(0);
  useBaganTick();

  useEffect(() => {
    const t = setInterval(() => tick((x) => x + 1), 30000);
    return () => clearInterval(t);
  }, []);

  // Pilih acara: yang terakhir dipakai, atau acara pertama yang masih punya seri tanpa foto.
  useEffect(() => {
    if (!events?.length || eventNo !== null) return;
    const saved = Number(localStorage.getItem("bsr_wasit_event"));
    if (saved && events.some((e) => e.no === saved)) return setEventNo(saved);
    const first = events.find((e) => (e.counts?.no_photo ?? 0) > 0) ?? events[0];
    setEventNo(first.no);
  }, [events, eventNo]);

  const nextHeatId = useMemo(() => heats?.find((h) => h.status === "no_photo")?._id, [heats]);
  const ev = events?.find((e) => e.no === eventNo);

  return (
    <main className="mx-auto max-w-lg pb-28">
      <header className="sticky top-0 z-10 bg-ink-900 text-white">
        <div className="flex items-center justify-between px-4 py-3">
          <div className="flex items-center gap-2.5">
            <BrandMark />
            <div className="leading-tight">
              <div className="font-display text-xl font-bold uppercase tracking-wide">{me?.name ?? "Wasit"}</div>
              <div className="text-xs text-ink-300">Pilih seri yang baru selesai</div>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <ConnDot />
            <LogoutButton />
          </div>
        </div>
        <LaneStripe />
      </header>

      <div className="px-4 pt-4">
        <label className="mb-1 block text-sm font-medium text-ink-600">Acara</label>
        <select
          className="w-full rounded-xl border-2 border-ink-100 bg-white px-3 py-3 text-lg font-semibold shadow-sm outline-none focus:border-track-500"
          value={eventNo ?? ""}
          onChange={(e) => {
            const v = Number(e.target.value);
            setEventNo(v);
            localStorage.setItem("bsr_wasit_event", String(v));
          }}
        >
          {events?.map((e) => (
            <option key={e._id} value={e.no}>
              {`Acara ${e.no} · ${shortDistance(e.name)} · ${e.round}${e.scheduled ? ` · ${e.scheduled}` : ""}  (${e.counts?.no_photo ?? 0} belum foto)`}
            </option>
          ))}
        </select>
        {ev && (
          <div className="mt-2 flex gap-3 text-sm text-ink-600">
            <span>{ev.counts?.total} seri</span>
            <span className="text-amber-700">{ev.counts?.pending} menunggu</span>
            <span className="text-emerald-700">{ev.counts?.done} selesai</span>
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 gap-2.5 px-4 pt-4">
        {!heats && <div className="py-10 text-center text-ink-400">Memuat…</div>}
        {heats?.map((h) => {
          const late = isLate(h);
          const isNext = h._id === nextHeatId;
          return (
            <Link
              key={h._id}
              href={`/wasit/seri/${h._id}`}
              className={`flex items-center gap-3 rounded-2xl border-2 bg-white px-4 py-3.5 shadow-sm transition active:scale-[0.99] ${
                isNext ? "border-track-500 bg-track-50 pulse-ring" : late ? "border-red-300 bg-red-50" : h.status === "done" ? "border-emerald-200" : "border-ink-100"
              }`}
            >
              <span className={`h-4 w-4 shrink-0 rounded-full ${STATUS_DOT[late ? "late" : h.status]}`} />
              <span className="flex-1">
                <span className="font-display text-2xl font-bold">Seri {h.heatNo}<span className="text-ink-300">/{h.heatTotal}</span></span>
                {h.scheduled && <span className="ml-2 font-display text-xl font-semibold text-ink-400 tabular">{h.scheduled}</span>}
                {isNext && <span className="ml-2 rounded-md bg-track-600 px-1.5 py-0.5 align-middle text-[11px] font-bold tracking-wider text-white">BERIKUTNYA</span>}
              </span>
              <span className="text-sm text-ink-500">{h.photoCount > 0 ? `${h.photoCount} foto` : late ? "Terlambat" : ""}</span>
            </Link>
          );
        })}
      </div>
      <UploadQueueBar />
    </main>
  );
}
