"use client";
/**
 * Pemilih acara yang rapi: tombol besar berisi acara terpilih, lalu panel berisi kotak cari
 * dan daftar acara dikelompokkan per jarak (30 m, 60 m, 80 m, 100 m, Estafet) lengkap dengan
 * jam, babak, dan progres foto. Di HP tampil sebagai lembar dari bawah.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import type { EventT } from "@/lib/client/types";

function split(name: string) {
  const relay = /^Estafet/i.test(name);
  const m = /^(?:Estafet\s+)?([\d×x]+)\s*Meter\s*(.*)$/i.exec(name);
  const dist = m ? `${relay ? "Estafet " : ""}${m[1]} m` : name;
  return { group: dist, dist, category: m ? m[2] : "" };
}

const shortName = (n: string) => n.replace(/\bMeter\b/i, "m");

function Progress({ c }: { c?: EventT["counts"] }) {
  if (!c?.total) return null;
  const pct = (n: number) => `${(n / c.total) * 100}%`;
  return (
    <div className="flex h-1.5 w-full overflow-hidden rounded-full bg-ink-100" aria-hidden>
      <div className="bg-emerald-500" style={{ width: pct(c.done) }} />
      <div className="bg-amber-400" style={{ width: pct(c.pending) }} />
    </div>
  );
}

function Badge({ no, active }: { no: number; active?: boolean }) {
  return (
    <span
      className={`flex h-11 w-11 shrink-0 flex-col items-center justify-center rounded-xl font-display leading-none ${
        active ? "bg-track-600 text-white" : "bg-ink-900 text-white"
      }`}
    >
      <span className="text-[9px] font-semibold uppercase tracking-wider opacity-70">Acara</span>
      <span className="text-lg font-bold">{no}</span>
    </span>
  );
}

export function EventPicker({
  events,
  value,
  onChange,
  allowAll = false,
  compact = false,
}: {
  events: EventT[] | undefined;
  value: number | null;
  onChange: (no: number | null) => void;
  /** Tampilkan pilihan "Semua acara" (admin). */
  allowAll?: boolean;
  /** Tombol pendek untuk baris filter admin. */
  compact?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const box = useRef<HTMLDivElement>(null);
  const search = useRef<HTMLInputElement>(null);
  const cur = events?.find((e) => e.no === value) ?? null;

  useEffect(() => {
    if (!open) return;
    setQ("");
    const t = setTimeout(() => search.current?.focus({ preventScroll: true }), 50);
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    const onDown = (e: MouseEvent) => box.current && !box.current.contains(e.target as Node) && setOpen(false);
    document.addEventListener("keydown", onKey);
    document.addEventListener("mousedown", onDown);
    return () => {
      clearTimeout(t);
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("mousedown", onDown);
    };
  }, [open]);

  // Tandai acara aktif agar langsung terlihat saat panel dibuka
  useEffect(() => {
    if (open) setTimeout(() => box.current?.querySelector("[data-active=true]")?.scrollIntoView({ block: "center" }), 60);
  }, [open]);

  const groups = useMemo(() => {
    // Semua kata harus ada (urutan bebas): "smp estafet", "60 putri", "acara 12"
    const terms = q.toLowerCase().replace(/\bacara\b/g, " ").split(/\s+/).filter(Boolean);
    const list = (events ?? []).filter((e) => {
      const hay = ` ${e.no} ${e.name} ${shortName(e.name)} ${e.round} ${e.scheduled} `.toLowerCase();
      return terms.every((t) => (/^\d+$/.test(t) ? hay.includes(` ${t} `) || hay.includes(` ${t}`) : hay.includes(t)));
    });
    const map = new Map<string, EventT[]>();
    for (const e of list) {
      const g = split(e.name).group;
      if (!map.has(g)) map.set(g, []);
      map.get(g)!.push(e);
    }
    return [...map.entries()];
  }, [events, q]);

  const pick = (no: number | null) => {
    onChange(no);
    setOpen(false);
  };

  const curSplit = cur ? split(cur.name) : null;

  return (
    <div ref={box} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-haspopup="listbox"
        aria-expanded={open}
        className={`flex w-full items-center gap-3 rounded-2xl bg-white text-left shadow-sm ring-1 transition hover:ring-ink-200 ${
          open ? "ring-2 ring-track-500" : "ring-ink-100"
        } ${compact ? "min-w-72 px-2.5 py-1.5" : "px-3 py-2.5"}`}
      >
        {cur ? (
          <>
            {!compact && <Badge no={cur.no} active />}
            <span className="min-w-0 flex-1">
              <span className="block truncate font-bold leading-tight text-ink-900">
                {compact && <span className="mr-1 text-track-700">Acara {cur.no} ·</span>}
                {curSplit!.dist} <span className="font-semibold text-ink-600">{curSplit!.category}</span>
              </span>
              <span className="block truncate text-xs text-ink-500">
                {cur.round}
                {cur.scheduled && ` · ${cur.scheduled}`}
                {cur.counts && ` · ${cur.counts.done}/${cur.counts.total} selesai`}
              </span>
            </span>
          </>
        ) : (
          <span className="flex-1 px-1 font-semibold text-ink-700">{allowAll ? "Semua acara" : "Pilih acara"}</span>
        )}
        <svg className={`h-5 w-5 shrink-0 text-ink-400 transition ${open ? "rotate-180" : ""}`} viewBox="0 0 20 20" fill="currentColor" aria-hidden>
          <path fillRule="evenodd" d="M5.23 7.21a.75.75 0 011.06.02L10 11.06l3.71-3.83a.75.75 0 111.08 1.04l-4.25 4.39a.75.75 0 01-1.08 0L5.21 8.27a.75.75 0 01.02-1.06z" clipRule="evenodd" />
        </svg>
      </button>

      {open && (
        <>
          <div className="fixed inset-0 z-30 bg-ink-900/40 backdrop-blur-[1px] sm:hidden" onClick={() => setOpen(false)} />
          <div
            role="listbox"
            className="fixed inset-x-0 bottom-0 z-40 flex max-h-[85dvh] flex-col overflow-hidden rounded-t-3xl bg-white shadow-2xl ring-1 ring-ink-100 sm:absolute sm:inset-x-auto sm:bottom-auto sm:right-0 sm:top-full sm:mt-2 sm:max-h-[70vh] sm:w-[28rem] sm:rounded-2xl"
          >
            <div className="mx-auto mt-2 h-1.5 w-10 rounded-full bg-ink-200 sm:hidden" />
            <div className="border-b border-ink-100 p-3">
              <input
                ref={search}
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Cari no. acara, jarak, SD/SMP/SMA, putra/putri…"
                className="w-full rounded-xl bg-ink-50 px-3.5 py-2.5 outline-none ring-1 ring-ink-100 focus:bg-white focus:ring-2 focus:ring-track-400"
              />
              <div className="mt-2 flex items-center gap-3 text-[11px] text-ink-500">
                <span className="flex items-center gap-1"><i className="h-2 w-2 rounded-full bg-emerald-500" /> selesai</span>
                <span className="flex items-center gap-1"><i className="h-2 w-2 rounded-full bg-amber-400" /> menunggu admin</span>
                <span className="flex items-center gap-1"><i className="h-2 w-2 rounded-full bg-ink-200" /> belum foto</span>
              </div>
            </div>

            <div className="overflow-y-auto overscroll-contain pb-[env(safe-area-inset-bottom)]">
              {allowAll && !q && (
                <button
                  type="button"
                  onClick={() => pick(null)}
                  data-active={value === null}
                  className={`flex w-full items-center gap-3 px-4 py-3 text-left font-semibold hover:bg-ink-50 ${value === null ? "bg-track-50 text-track-800" : ""}`}
                >
                  ☰ Semua acara
                </button>
              )}
              {groups.length === 0 && <div className="px-4 py-10 text-center text-ink-400">Acara tidak ditemukan</div>}
              {groups.map(([g, list]) => (
                <section key={g}>
                  <div className="sticky top-0 z-10 flex items-center justify-between bg-ink-50/95 px-4 py-1.5 text-xs font-bold uppercase tracking-wider text-ink-500 backdrop-blur">
                    <span>{g}</span>
                    <span className="font-semibold normal-case tracking-normal text-ink-400">{list.length} acara</span>
                  </div>
                  {list.map((e) => {
                    const s = split(e.name);
                    const active = e.no === value;
                    const c = e.counts;
                    const allDone = c && c.total > 0 && c.done === c.total;
                    return (
                      <button
                        type="button"
                        key={e._id}
                        role="option"
                        aria-selected={active}
                        data-active={active}
                        onClick={() => pick(e.no)}
                        className={`flex w-full items-center gap-3 border-l-4 px-3 py-2.5 text-left transition hover:bg-ink-50 ${
                          active ? "border-track-600 bg-track-50" : "border-transparent"
                        }`}
                      >
                        <Badge no={e.no} active={active} />
                        <span className="min-w-0 flex-1">
                          <span className="flex items-baseline gap-2">
                            <span className="truncate font-bold text-ink-900">{s.category || s.dist}</span>
                            {e.scheduled && <span className="ml-auto shrink-0 font-display text-base font-semibold text-track-700 tabular">{e.scheduled}</span>}
                          </span>
                          <span className="mt-0.5 flex items-center gap-2 text-xs text-ink-500">
                            <span className="truncate">{e.round}</span>
                            {c && (
                              <span className={`ml-auto shrink-0 font-semibold ${allDone ? "text-emerald-700" : c.no_photo ? "text-ink-600" : "text-amber-700"}`}>
                                {allDone ? "✔ semua selesai" : `${c.no_photo} belum foto · ${c.total} seri`}
                              </span>
                            )}
                          </span>
                          <span className="mt-1 block">
                            <Progress c={c} />
                          </span>
                        </span>
                      </button>
                    );
                  })}
                </section>
              ))}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
