"use client";
import { use, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { mutate } from "swr";
import { useLive } from "@/lib/client/live";
import type { HeatDetail } from "@/lib/client/types";
import { enqueuePhoto, onUploaded, retryAll, subscribeQueue, type QueueState } from "@/lib/client/uploadQueue";
import { StatusBadge } from "@/components/ui";
import { LaneStripe } from "@/components/Brand";
import { heatLabel, shortDistance } from "@/lib/client/format";

export default function WasitHeatPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const router = useRouter();
  const key = `/api/heats/${id}`;
  const { data, error } = useLive<HeatDetail>(key);
  const [queue, setQueue] = useState<QueueState[]>([]);
  const [justSent, setJustSent] = useState(false);
  const camRef = useRef<HTMLInputElement>(null);
  const galRef = useRef<HTMLInputElement>(null);

  useEffect(() => subscribeQueue(setQueue), []);
  useEffect(
    () =>
      onUploaded((hid) => {
        if (hid !== id) return;
        mutate(key);
        setJustSent(true);
      }),
    [id, key]
  );
  useEffect(() => setJustSent(false), [id]);

  const myQueue = queue.filter((q) => q.heatId === id);
  const nextHeat = useMemo(() => {
    if (!data) return null;
    return data.siblings.find((s) => s.heatNo > data.heat.heatNo) ?? null;
  }, [data]);

  if (error) return <div className="p-6 text-red-600">{(error as Error).message}</div>;
  if (!data) return <div className="p-10 text-center text-ink-400">Memuat…</div>;
  const { heat, event, entries, photos } = data;
  const label = heatLabel(heat);
  const uploading = myQueue.length > 0;
  const okCount = photos.filter((p) => !p.rejected).length;

  async function onFiles(files: FileList | null) {
    if (!files?.length) return;
    setJustSent(false);
    for (const f of Array.from(files)) await enqueuePhoto(id, label, f);
  }

  return (
    <main className="mx-auto max-w-lg pb-36">
      <header className="sticky top-0 z-10 bg-ink-900 text-white">
        <div className="px-4 pb-3 pt-3">
          <div className="flex items-center justify-between">
            <Link href="/wasit" className="rounded-lg px-2 py-1 text-sm font-semibold text-ink-200 ring-1 ring-white/15">← Daftar seri</Link>
            <StatusBadge status={heat.status} />
          </div>
          <div className="mt-3 text-xs font-semibold uppercase tracking-[0.18em] text-track-300">
            Acara {heat.eventNo} · {event?.round}
          </div>
          <h1 className="font-display text-2xl font-bold uppercase leading-tight">{shortDistance(heat.eventName)}</h1>
          <div className="flex items-baseline gap-3 font-display">
            <span className="text-5xl font-extrabold text-track-400">Seri {heat.heatNo}<span className="text-ink-400">/{heat.heatTotal}</span></span>
            {heat.scheduled && <span className="text-2xl font-semibold text-ink-300 tabular">± {heat.scheduled}</span>}
          </div>
        </div>
        <LaneStripe />
      </header>

      <section className="px-4 pt-4">
        <div className="grid grid-cols-2 gap-3">
          <button onClick={() => camRef.current?.click()} className="flex flex-col items-center gap-1 rounded-2xl bg-track-600 py-7 font-display text-2xl font-bold uppercase tracking-wide text-white shadow-lg shadow-track-600/30 active:bg-track-700">
            <span className="text-3xl">📷</span>Ambil foto
          </button>
          <button onClick={() => galRef.current?.click()} className="flex flex-col items-center gap-1 rounded-2xl border-2 border-ink-200 bg-white py-7 font-display text-2xl font-bold uppercase tracking-wide text-ink-800 active:bg-ink-50">
            <span className="text-3xl">🖼️</span>Galeri
          </button>
        </div>
        <input ref={camRef} type="file" accept="image/*" capture="environment" hidden onChange={(e) => { onFiles(e.target.files); e.target.value = ""; }} />
        <input ref={galRef} type="file" accept="image/*" multiple hidden onChange={(e) => { onFiles(e.target.files); e.target.value = ""; }} />

        {(photos.length > 0 || uploading) && (
          <div className="mt-3 grid grid-cols-3 gap-2">
            {photos.map((p) => (
              <a key={p._id} href={p.url} target="_blank" className="relative block aspect-square overflow-hidden rounded-lg bg-ink-100">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={p.url} alt="" className={`h-full w-full object-cover ${p.rejected ? "opacity-40 grayscale" : ""}`} loading="lazy" />
                {p.rejected ? (
                  <span className="absolute inset-x-1 bottom-1 rounded bg-red-600 px-1.5 text-center text-xs font-semibold text-white">Ditolak</span>
                ) : (
                  <span className="absolute bottom-1 right-1 rounded bg-emerald-600 px-1.5 text-xs font-semibold text-white">✓</span>
                )}
              </a>
            ))}
            {myQueue.map((q) => (
              <div key={q.id} className="relative aspect-square overflow-hidden rounded-lg bg-ink-100">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={q.previewUrl} alt="" className="h-full w-full object-cover opacity-60" />
                <div className="absolute inset-x-1 bottom-1">
                  {q.status === "failed" ? (
                    <button onClick={retryAll} className="w-full rounded bg-red-600 px-1 py-0.5 text-xs font-semibold text-white">
                      Gagal · Ulangi
                    </button>
                  ) : (
                    <div className="h-2 overflow-hidden rounded bg-white/70">
                      <div className="h-full bg-track-600 transition-all" style={{ width: `${q.status === "uploading" ? q.progress * 100 : 3}%` }} />
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
        {okCount === 0 && !uploading && photos.length === 0 && (
          <p className="mt-3 rounded-lg bg-ink-50 px-3 py-2 text-center text-ink-500">Belum ada foto untuk seri ini</p>
        )}
      </section>

      {entries.length > 0 && (
        <section className="px-4 pt-6">
          <h2 className="mb-2 font-bold text-ink-700">Peserta seri ini</h2>
          <ul className="card divide-y divide-ink-50 overflow-hidden">
            {entries.map((e) => (
              <li key={e._id} className="flex items-baseline gap-2 px-3 py-2">
                <span className="w-8 shrink-0 text-sm font-bold text-ink-500">L{e.lane ?? "-"}</span>
                {!e.teamMembers?.length && <span className="w-14 shrink-0 font-mono font-semibold">{e.bib}</span>}
                <span className="min-w-0 flex-1 truncate">{e.name}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <div className="fixed inset-x-0 bottom-0 z-20 mx-auto max-w-lg border-t border-ink-100 bg-white/95 px-4 pb-4 pt-3 backdrop-blur">
        {uploading ? (
          <div className="mb-2 rounded-lg bg-ink-800 px-3 py-2 text-center font-semibold text-white">Mengirim foto… (otomatis dikirim ulang bila sinyal putus)</div>
        ) : justSent || okCount > 0 ? (
          <div className="mb-2 rounded-lg bg-emerald-600 px-3 py-2 text-center font-semibold text-white">Foto terkirim ✓ ({okCount})</div>
        ) : null}
        <div className="flex gap-2">
          <button onClick={() => router.push("/wasit")} className="flex-1 rounded-xl border-2 border-ink-200 py-4 font-display text-xl font-bold uppercase tracking-wide text-ink-700">
            Daftar seri
          </button>
          {nextHeat && (
            <button onClick={() => router.push(`/wasit/seri/${nextHeat._id}`)} className="flex-1 rounded-xl bg-track-600 py-4 font-display text-xl font-bold uppercase tracking-wide text-white">
              Seri {nextHeat.heatNo} →
            </button>
          )}
        </div>
      </div>
    </main>
  );
}
