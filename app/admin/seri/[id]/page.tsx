"use client";
import { use, useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { mutate } from "swr";
import { useLive } from "@/lib/client/live";
import { api } from "@/lib/client/fetcher";
import type { EventT, HeatDetail, HeatT, Me } from "@/lib/client/types";
import { PhotoViewer } from "@/components/PhotoViewer";
import { OcrChip, OcrMismatchPopup } from "@/components/OcrCheck";
import { StatusBadge, Spinner } from "@/components/ui";
import { TimeInput } from "@/components/TimeInput";
import { BaganStatus } from "@/components/BaganStatus";
import { focusNextTime, useResultsForm } from "@/lib/client/results";
import { clock, shortDistance } from "@/lib/client/format";
import { isLate } from "@/lib/client/late";
import { VIEWING_TTL_MS } from "@/lib/constants";

const ACTION_LABEL: Record<string, string> = {
  upload: "Unggah foto",
  edit_time: "Edit waktu/KET.",
  bagan: "Kirim ke Bagan",
  mark_done: "Tandai selesai",
  undo_done: "Batalkan selesai",
  move_photo: "Pindah foto",
  resend: "Foto ulang",
};

export default function AdminHeatPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const router = useRouter();
  const key = `/api/heats/${id}`;
  const { data, error } = useLive<HeatDetail>(key);
  const { data: me } = useLive<Me>("/api/auth/me", { refreshInterval: 0 });
  const [photoIdx, setPhotoIdx] = useState(0);
  const [fullscreen, setFullscreen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const results = useResultsForm(data?.entries, id);
  const { form, update, rowErr, dirtyCount } = results;

  // Penanda "sedang dicek": heartbeat 60 detik, dilepas saat keluar.
  useEffect(() => {
    const ping = () => api(`/api/heats/${id}/viewing`, { method: "POST", json: {} }).catch(() => {});
    ping();
    const t = setInterval(ping, 60000);
    const release = () => navigator.sendBeacon?.(`/api/heats/${id}/viewing`, new Blob([JSON.stringify({ release: true })], { type: "application/json" }));
    window.addEventListener("pagehide", release);
    return () => {
      clearInterval(t);
      window.removeEventListener("pagehide", release);
      api(`/api/heats/${id}/viewing`, { method: "POST", json: { release: true } }).catch(() => {});
    };
  }, [id]);

  useEffect(() => {
    setPhotoIdx(0);
    setMsg(null);
  }, [id]);

  // Tandai sudah dilihat (untuk badge "Baru" di antrian)
  useEffect(() => {
    if (data?.heat.lastPhotoAt) localStorage.setItem(`bsr_seen_${id}`, data.heat.lastPhotoAt);
  }, [data?.heat.lastPhotoAt, id]);

  const photos = data?.photos ?? [];
  useEffect(() => {
    if (photoIdx >= photos.length && photos.length) setPhotoIdx(photos.length - 1);
  }, [photos.length, photoIdx]);

  const toggleDone = useCallback(
    async (done: boolean) => {
      if (done && dirtyCount > 0) {
        const r = await results.save();
        if (!r.ok && /Perbaiki|tidak valid/.test(r.text)) return setMsg(r);
      }
      setBusy(true);
      try {
        await api(`/api/heats/${id}/done`, { method: "POST", json: { done } });
        setMsg({ ok: true, text: done ? "Ditandai selesai ✓" : "Status selesai dibatalkan" });
        mutate(key);
        mutate((k) => typeof k === "string" && k.startsWith("/api/heats?"));
      } catch (e) {
        setMsg({ ok: false, text: (e as Error).message });
      } finally {
        setBusy(false);
      }
    },
    [id, key, dirtyCount, results]
  );

  // Pintasan keyboard: ←/→ ganti foto, S tandai selesai, Esc kembali
  const stateRef = useRef({ photos: 0, status: "", fullscreen: false });
  stateRef.current = { photos: photos.length, status: data?.heat.status ?? "", fullscreen };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      const typing = t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.tagName === "SELECT" || t.isContentEditable);
      if (e.key === "Escape") {
        if (typing) return (t as HTMLInputElement).blur();
        if (!stateRef.current.fullscreen) router.push("/admin");
        return;
      }
      if (typing || e.ctrlKey || e.metaKey || e.altKey) return;
      const n = stateRef.current.photos;
      if (e.key === "ArrowRight" && n) setPhotoIdx((i) => (i + 1) % n);
      else if (e.key === "ArrowLeft" && n) setPhotoIdx((i) => (i - 1 + n) % n);
      else if ((e.key === "s" || e.key === "S") && stateRef.current.status !== "done") {
        e.preventDefault();
        toggleDone(true);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [router, toggleDone]);

  if (error) return <div className="p-8 text-red-600">{(error as Error).message}</div>;
  if (!data) return <div className="p-16 text-center text-ink-400">Memuat…</div>;
  const { heat, event, entries, logs, siblings } = data;
  const viewing =
    heat.viewingBy && heat.viewingBy !== me?.name && heat.viewingAt && Date.now() - new Date(heat.viewingAt).getTime() < VIEWING_TTL_MS ? heat.viewingBy : null;
  const idx = siblings.findIndex((s) => s._id === id);
  const prev = siblings[idx - 1];
  const next = siblings[idx + 1];

  return (
    <main className="mx-auto max-w-[1600px] px-5 py-4">
      <OcrMismatchPopup heat={heat} photos={photos} heatKey={key} showPhoto={setPhotoIdx} />
      <div className="mb-3 flex flex-wrap items-center gap-3">
        <Link href="/admin" className="rounded-xl bg-white px-3 py-1.5 font-medium shadow-sm ring-1 ring-ink-100 hover:bg-ink-50">
          ← Antrian <kbd className="ml-1 text-xs text-ink-400">Esc</kbd>
        </Link>
        <div>
          <div className="text-xs font-semibold uppercase tracking-[0.16em] text-ink-400">
            Acara {heat.eventNo} · {event?.round} {event?.scheduled && `· mulai ${event.scheduled}`}
          </div>
          <h1 className="font-display text-3xl font-bold uppercase leading-tight">
            {shortDistance(heat.eventName)} <span className="text-ink-300">·</span>{" "}
            <span className="text-track-600">Seri {heat.heatNo}/{heat.heatTotal}</span>{" "}
            <span className="text-xl font-semibold text-ink-400 tabular">± {heat.scheduled}</span>
          </h1>
        </div>
        <StatusBadge status={heat.status} late={isLate(heat)} />
        {heat.extraPhoto && heat.status === "pending" && <span className="rounded-full bg-orange-500 px-2.5 py-0.5 text-sm font-bold text-white">Foto tambahan</span>}
        {heat.resendRequest && <span className="rounded-full bg-red-600 px-2.5 py-0.5 text-sm font-bold text-white">⟳ Menunggu foto ulang dari wasit</span>}
        {viewing && <span className="rounded-full bg-violet-600 px-2.5 py-0.5 text-sm font-bold text-white">Sedang dicek {viewing}</span>}
        <div className="ml-auto flex gap-2">
          {prev && (
            <Link href={`/admin/seri/${prev._id}`} className="rounded-xl bg-white px-3 py-1.5 font-medium shadow-sm ring-1 ring-ink-100 hover:bg-ink-50">
              ‹ Seri {prev.heatNo}
            </Link>
          )}
          {next && (
            <Link href={`/admin/seri/${next._id}`} className="rounded-xl bg-white px-3 py-1.5 font-medium shadow-sm ring-1 ring-ink-100 hover:bg-ink-50">
              Seri {next.heatNo} ›
            </Link>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        <section>
          <PhotoViewer photos={photos} index={Math.min(photoIdx, Math.max(0, photos.length - 1))} setIndex={setPhotoIdx} fullscreen={fullscreen} setFullscreen={setFullscreen} />
          {photos.length > 0 && <OcrChip photo={photos[Math.min(photoIdx, photos.length - 1)]} heatKey={key} />}
          {photos.length > 0 && <MovePhoto photoId={photos[Math.min(photoIdx, photos.length - 1)]._id} currentHeatId={id} />}
          <p className="mt-2 text-sm text-ink-500">
            Pintasan: <kbd>←</kbd>/<kbd>→</kbd> ganti foto · <kbd>S</kbd> tandai selesai · <kbd>Esc</kbd> kembali
          </p>
        </section>

        <section>
          {heat.status !== "done" ? (
            <button onClick={() => toggleDone(true)} disabled={busy} className="flex w-full items-center justify-center gap-2 rounded-2xl bg-emerald-600 px-6 py-5 font-display text-2xl font-bold uppercase tracking-wide text-white shadow-lg shadow-emerald-600/25 transition hover:bg-emerald-700 disabled:opacity-60">
              {busy && <Spinner />} ✓ Tandai selesai <kbd className="rounded bg-white/20 px-1.5 text-sm">S</kbd>
            </button>
          ) : (
            <div className="flex items-center justify-between gap-2 rounded-2xl bg-emerald-50 px-4 py-4 ring-2 ring-emerald-300">
              <span className="text-lg font-semibold text-emerald-800">
                ✔ Selesai oleh {heat.doneBy} · {clock(heat.doneAt)}
              </span>
              <button onClick={() => toggleDone(false)} disabled={busy} className="rounded-lg border border-emerald-300 bg-white px-3 py-1.5 text-sm font-semibold text-emerald-900">
                Batalkan
              </button>
            </div>
          )}
          {msg && <div className={`mt-2 rounded-lg px-3 py-2 font-semibold ${msg.ok ? "bg-emerald-50 text-emerald-800" : "bg-red-50 text-red-700"}`}>{msg.text}</div>}
          {heat.photoCount === 0 && heat.status !== "done" && <p className="mt-2 text-sm text-amber-700">⚠ Seri ini belum punya foto finish.</p>}

          <div className="mb-1 mt-5 flex items-center justify-between">
            <h3 className="font-display text-xl font-bold uppercase tracking-wide">Waktu & keterangan</h3>
            <BaganStatus heat={heat} entries={entries} />
          </div>
          <div className="card overflow-hidden">
            <table className="w-full text-left">
              <thead className="bg-ink-900 text-xs uppercase tracking-wider text-ink-200">
                <tr>
                  <th className="px-2 py-2">Lint</th>
                  <th className="px-2 py-2">No.</th>
                  <th className="px-2 py-2">Nama / Klub</th>
                  <th className="w-32 px-2 py-2">Waktu</th>
                  <th className="w-24 px-2 py-2">KET.</th>
                  <th className="px-2 py-2">Per.</th>
                </tr>
              </thead>
              <tbody>
                {entries.map((e) => {
                  const f = form[e._id];
                  if (!f) return null;
                  const tim = !!e.teamMembers?.length;
                  return (
                    <tr key={e._id} className={`border-t border-ink-100 align-top ${rowErr[e._id] ? "bg-red-50" : e.baganPending ? "bg-amber-50" : ""}`}>
                      <td className="px-2 py-2"><span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-ink-900 font-display text-lg font-bold text-white">{e.lane ?? "-"}</span></td>
                      <td className="px-2 py-2 font-display text-lg font-bold tabular">{tim ? "" : e.bib}</td>
                      <td className="px-2 py-2">
                        <div className="font-semibold leading-tight">{e.name}</div>
                        <div className="text-sm text-ink-500">{e.club}</div>
                        {tim ? <div className="text-xs text-ink-500">{e.teamMembers!.map((m) => `${m.bib} ${m.name}`).join(" · ")}</div> : null}
                        {rowErr[e._id] && <div className="text-sm text-red-700">{rowErr[e._id]}</div>}
                      </td>
                      <td className="px-2 py-2">
                        <TimeInput value={f.time} onChange={(v) => update(e._id, { time: v })} onEnter={() => focusNextTime(document.activeElement as HTMLElement)} />
                      </td>
                      <td className="px-2 py-2">
                        <select value={f.remark} onChange={(ev) => update(e._id, { remark: ev.target.value })} className="w-full rounded-lg border border-ink-200 bg-white px-1 py-2">
                          <option value="">—</option>
                          <option>DNS</option>
                          <option>DNF</option>
                          <option>DQ</option>
                        </select>
                      </td>
                      <td className="px-2 py-2 font-display text-lg font-bold text-track-600">{e.rank ? `#${e.rank}` : ""}</td>
                    </tr>
                  );
                })}
                {entries.length === 0 && (
                  <tr>
                    <td colSpan={6} className="px-3 py-3 text-center text-ink-400">Belum ada peserta (finalis muncul setelah penyisihan diisi)</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          <div className="mt-2 flex items-center gap-3">
            <button
              onClick={async () => setMsg(await results.save())}
              disabled={results.saving || dirtyCount === 0}
              className="flex items-center gap-2 rounded-xl bg-track-600 px-5 py-2.5 font-semibold text-white shadow-md shadow-track-600/25 transition hover:bg-track-700 disabled:opacity-40 disabled:shadow-none"
            >
              {results.saving && <Spinner />} 💾 Simpan & kirim ke Bagan{dirtyCount ? ` (${dirtyCount})` : ""}
            </button>
            <span className="text-sm text-ink-500">Enter = baris berikutnya · format 12,98 atau 2:31,45</span>
          </div>

          <h3 className="mb-1 mt-6 font-display text-xl font-bold uppercase tracking-wide">Riwayat aksi</h3>
          <ul className="card max-h-64 divide-y divide-ink-50 overflow-y-auto text-sm">
            {logs.length === 0 && <li className="px-3 py-2 text-ink-400">Belum ada aksi</li>}
            {logs.map((l) => (
              <li key={l._id} className="px-3 py-1.5">
                <span className="font-mono text-ink-500">{clock(l.at)}</span> · <b>{l.actor}</b> · {ACTION_LABEL[l.action] ?? l.action}
                {l.detail && <span className="text-ink-500"> — {l.detail}</span>}
              </li>
            ))}
          </ul>
        </section>
      </div>
    </main>
  );
}

function MovePhoto({ photoId, currentHeatId }: { photoId: string; currentHeatId: string }) {
  const [open, setOpen] = useState(false);
  const [eventNo, setEventNo] = useState("");
  const [target, setTarget] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const { data: events } = useLive<EventT[]>(open ? "/api/events" : null, { refreshInterval: 0 });
  const { data: heats } = useLive<HeatT[]>(open && eventNo ? `/api/heats?event=${eventNo}` : null, { refreshInterval: 0 });

  if (!open) {
    return (
      <button onClick={() => setOpen(true)} className="mt-2 text-sm text-track-700 underline">
        Foto salah seri? Pindahkan foto ini…
      </button>
    );
  }
  return (
    <div className="mt-2 flex flex-wrap items-center gap-2 rounded-lg border border-ink-200 bg-ink-50 p-2">
      <span className="text-sm font-medium">Pindah ke:</span>
      <select value={eventNo} onChange={(e) => { setEventNo(e.target.value); setTarget(""); }} className="rounded border border-ink-300 bg-white px-2 py-1">
        <option value="">Pilih acara</option>
        {events?.map((e) => (
          <option key={e._id} value={e.no}>Acara {e.no} · {shortDistance(e.name)} · {e.round}</option>
        ))}
      </select>
      <select value={target} onChange={(e) => setTarget(e.target.value)} className="rounded border border-ink-300 bg-white px-2 py-1" disabled={!heats}>
        <option value="">Pilih seri</option>
        {heats?.filter((h) => h._id !== currentHeatId).map((h) => (
          <option key={h._id} value={h._id}>Seri {h.heatNo}/{h.heatTotal} {h.scheduled}</option>
        ))}
      </select>
      <button
        disabled={!target || busy}
        onClick={async () => {
          setBusy(true);
          setErr("");
          try {
            await api(`/api/photos/${photoId}`, { method: "PATCH", json: { heatId: target } });
            setOpen(false);
            mutate((k) => typeof k === "string" && k.startsWith("/api/"));
          } catch (e) {
            setErr((e as Error).message);
          } finally {
            setBusy(false);
          }
        }}
        className="rounded bg-track-700 px-3 py-1 font-semibold text-white disabled:opacity-50"
      >
        Pindahkan
      </button>
      <button onClick={() => setOpen(false)} className="text-sm text-ink-600">Batal</button>
      {err && <span className="text-sm text-red-600">{err}</span>}
    </div>
  );
}
