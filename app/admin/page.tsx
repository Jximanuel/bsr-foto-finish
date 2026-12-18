"use client";
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useLive } from "@/lib/client/live";
import type { EventT, HeatT, Me } from "@/lib/client/types";
import { Empty, StatusBadge } from "@/components/ui";
import { isLate } from "@/lib/client/late";
import { clock, shortDistance } from "@/lib/client/format";
import { VIEWING_TTL_MS, type HeatStatus } from "@/lib/constants";

type Tab = "pending" | "no_photo" | "done" | "all";
const TABS: { key: Tab; label: string }[] = [
  { key: "pending", label: "Menunggu" },
  { key: "no_photo", label: "Belum ada foto" },
  { key: "done", label: "Selesai" },
  { key: "all", label: "Semua" },
];

function seenKey(id: string) {
  return `bsr_seen_${id}`;
}

export default function AdminQueue() {
  const [tab, setTab] = useState<Tab>("pending");
  const [q, setQ] = useState("");
  const [qDebounced, setQDebounced] = useState("");
  const [eventNo, setEventNo] = useState("");
  const [now, setNow] = useState(Date.now());
  const { data: me } = useLive<Me>("/api/auth/me", { refreshInterval: 0 });
  const { data: events } = useLive<EventT[]>("/api/events");

  useEffect(() => {
    const saved = sessionStorage.getItem("bsr_admin_tab") as Tab | null;
    if (saved) setTab(saved);
    const t = setInterval(() => setNow(Date.now()), 10000);
    return () => clearInterval(t);
  }, []);
  useEffect(() => {
    const t = setTimeout(() => setQDebounced(q.trim()), 250);
    return () => clearTimeout(t);
  }, [q]);

  const params = new URLSearchParams();
  if (qDebounced) params.set("q", qDebounced);
  if (eventNo) params.set("event", eventNo);
  const { data: heats } = useLive<HeatT[]>(`/api/heats?${params}`);

  const counts = useMemo(() => {
    const c = { pending: 0, no_photo: 0, done: 0, all: heats?.length ?? 0, late: 0 };
    for (const h of heats ?? []) {
      c[h.status as HeatStatus]++;
      if (isLate(h, now)) c.late++;
    }
    return c;
  }, [heats, now]);

  const list = useMemo(() => {
    const l = (heats ?? []).filter((h) => tab === "all" || h.status === tab);
    if (tab === "pending") l.sort((a, b) => (b.lastPhotoAt ?? "").localeCompare(a.lastPhotoAt ?? ""));
    if (tab === "done") l.sort((a, b) => (b.doneAt ?? "").localeCompare(a.doneAt ?? ""));
    if (tab === "no_photo") l.sort((a, b) => Number(isLate(b, now)) - Number(isLate(a, now)));
    return l;
  }, [heats, tab, now]);

  return (
    <main className="mx-auto max-w-[1600px] px-5 py-4">
      <div className="flex flex-wrap items-center gap-3">
        <div className="flex rounded-2xl bg-white p-1 shadow-sm ring-1 ring-ink-100">
          {TABS.map((t) => (
            <button
              key={t.key}
              onClick={() => {
                setTab(t.key);
                sessionStorage.setItem("bsr_admin_tab", t.key);
              }}
              className={`rounded-xl px-4 py-2 font-semibold transition ${tab === t.key ? "bg-ink-900 text-white shadow" : "text-ink-500 hover:bg-ink-50 hover:text-ink-800"}`}
            >
              {t.label}{" "}
              <span className={`ml-1 rounded-full px-2 py-0.5 text-sm ${tab === t.key ? "bg-white/20" : t.key === "pending" && counts.pending ? "bg-track-500 text-white" : "bg-ink-100"}`}>
                {counts[t.key]}
              </span>
            </button>
          ))}
        </div>
        {counts.late > 0 && (
          <button onClick={() => setTab("no_photo")} className="rounded-xl bg-red-600 px-3 py-2 font-semibold text-white shadow-sm shadow-red-600/30">
            ⚠ {counts.late} seri terlambat tanpa foto
          </button>
        )}
        <div className="ml-auto flex gap-2">
          <select value={eventNo} onChange={(e) => setEventNo(e.target.value)} className="rounded-xl border-0 bg-white px-3 py-2 shadow-sm ring-1 ring-ink-100">
            <option value="">Semua acara</option>
            {events?.map((e) => (
              <option key={e._id} value={e.no}>
                Acara {e.no} · {shortDistance(e.name)} · {e.round}
              </option>
            ))}
          </select>
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Cari no. dada, nama, no. acara…"
            className="w-72 rounded-xl border-0 bg-white px-3 py-2 shadow-sm ring-1 ring-ink-100 outline-none focus:ring-2 focus:ring-track-400"
          />
        </div>
      </div>

      <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
        {!heats && <Empty>Memuat…</Empty>}
        {heats && list.length === 0 && <Empty>{tab === "pending" ? "Tidak ada seri yang menunggu diproses 🎉" : "Tidak ada seri"}</Empty>}
        {list.map((h) => (
          <HeatCard key={`${h._id}-${h.lastPhotoAt ?? ""}`} h={h} me={me?.name} now={now} />
        ))}
      </div>
    </main>
  );
}

function HeatCard({ h, me, now }: { h: HeatT; me?: string; now: number }) {
  const late = isLate(h, now);
  const viewing = h.viewingBy && h.viewingBy !== me && h.viewingAt && now - new Date(h.viewingAt).getTime() < VIEWING_TTL_MS ? h.viewingBy : null;
  const [isNew, setIsNew] = useState(false);
  useEffect(() => {
    if (h.status !== "pending" || !h.lastPhotoAt) return setIsNew(false);
    const seen = localStorage.getItem(seenKey(h._id));
    setIsNew(!seen || seen < h.lastPhotoAt);
  }, [h.status, h.lastPhotoAt, h._id]);

  return (
    <Link
      href={`/admin/seri/${h._id}`}
      className={`card-in group relative flex overflow-hidden rounded-2xl bg-white shadow-sm ring-1 transition hover:-translate-y-0.5 hover:shadow-lg ${
        viewing ? "ring-violet-300" : late ? "ring-red-300" : h.status === "pending" ? "ring-amber-300" : h.status === "done" ? "ring-emerald-200" : "ring-ink-100"
      }`}
    >
      <div className={`absolute inset-y-0 left-0 w-1 ${late ? "bg-red-500" : h.status === "pending" ? "bg-amber-400" : h.status === "done" ? "bg-emerald-500" : "bg-ink-200"}`} />
      <div className="relative ml-1 h-32 w-36 shrink-0 bg-ink-100">
        {h.thumbUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={h.thumbUrl} alt="" className="h-full w-full object-cover" loading="lazy" />
        ) : (
          <div className="flex h-full items-center justify-center text-sm text-ink-400">Belum ada foto</div>
        )}
        {h.photoCount > 1 && <span className="absolute bottom-1 right-1 rounded bg-black/70 px-1.5 text-xs text-white">{h.photoCount} foto</span>}
      </div>
      <div className="flex min-w-0 flex-1 flex-col gap-1 p-3">
        <div className="text-xs font-semibold uppercase tracking-wider text-ink-400">
          Acara {h.eventNo} · {h.round}
        </div>
        <div className="truncate font-bold leading-tight">{shortDistance(h.eventName)}</div>
        <div className="font-display text-2xl font-bold leading-none text-ink-900">
          Seri {h.heatNo}<span className="text-ink-300">/{h.heatTotal}</span> <span className="text-base font-semibold text-track-600 tabular">{h.scheduled}</span>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <StatusBadge status={h.status} late={late} />
          {isNew && <span className="rounded-full bg-track-600 px-2 py-0.5 text-xs font-bold text-white">Baru</span>}
          {h.extraPhoto && h.status === "pending" && <span className="rounded-full bg-orange-500 px-2 py-0.5 text-xs font-bold text-white">Foto tambahan</span>}
          {h.resendRequest && <span className="rounded-full bg-red-600 px-2 py-0.5 text-xs font-bold text-white">⟳ Menunggu foto ulang</span>}
          {(h.ocrWarn ?? 0) > 0 && <span className="rounded-full bg-red-600 px-2 py-0.5 text-xs font-bold text-white">⚠ Data tidak sesuai</span>}
          {viewing && <span className="rounded-full bg-violet-600 px-2 py-0.5 text-xs font-bold text-white">Sedang dicek {viewing}</span>}
        </div>
        <div className="mt-auto truncate text-xs text-ink-500">
          {h.status === "done"
            ? `✔ ${h.doneBy} · ${clock(h.doneAt)}`
            : h.lastPhotoAt
              ? `📷 ${clock(h.lastPhotoAt)} · ${h.lastPhotoBy}`
              : ""}
        </div>
      </div>
    </Link>
  );
}
