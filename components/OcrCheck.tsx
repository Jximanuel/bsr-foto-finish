"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { mutate } from "swr";
import { api } from "@/lib/client/fetcher";
import type { HeatT, PhotoT } from "@/lib/client/types";

const started = new Set<string>();

/** Foto yang belum diperiksa model ML (mis. pemeriksaan otomatis saat unggah gagal) diperiksa dari layar admin. */
function useAutoCheck(photos: PhotoT[], heatKey: string) {
  useEffect(() => {
    const todo = photos.filter((p) => !p.ocr && !started.has(p._id) && Date.now() - Date.parse(p.uploadedAt) > 45_000);
    if (!todo.length) return;
    todo.forEach((p) => started.add(p._id));
    (async () => {
      for (const p of todo) {
        await api(`/api/photos/${p._id}/check`, { method: "POST" }).catch(() => {});
      }
      mutate(heatKey);
    })();
  }, [photos, heatKey]);
}

/** Admin menolak foto dan meminta wasit mengirim ulang. */
export async function requestResend(photoId: string, reason: string) {
  await api(`/api/photos/${photoId}/resend`, { method: "POST", json: { reason } });
  mutate((k) => typeof k === "string" && k.startsWith("/api/"));
}

function reasonOf(photo: PhotoT) {
  const o = photo.ocr;
  if (o?.status === "tidak_sesuai") return `Lembar yang terkirim: ${o.summary}`;
  if (o?.status === "tidak_terbaca") return "Lembar juri tidak terbaca jelas";
  return "Foto tidak sesuai dengan seri ini";
}

export function OcrChip({ photo, heatKey }: { photo?: PhotoT; heatKey: string }) {
  const [busy, setBusy] = useState(false);
  if (!photo) return null;
  const o = photo.ocr;
  const recheck = async () => {
    setBusy(true);
    await api(`/api/photos/${photo._id}/check`, { method: "POST" }).catch(() => {});
    setBusy(false);
    mutate(heatKey);
  };
  const style =
    !o || busy
      ? "bg-ink-50 text-ink-500 ring-ink-100"
      : o.status === "cocok"
        ? "bg-emerald-50 text-emerald-800 ring-emerald-200"
        : o.status === "tidak_sesuai" && !o.dismissed
          ? "bg-red-50 text-red-800 ring-red-200"
          : "bg-amber-50 text-amber-800 ring-amber-200";
  const label =
    !o || busy
      ? "Membaca lembar juri…"
      : o.status === "cocok"
        ? "✓ Lembar cocok dengan seri ini"
        : o.status === "tidak_sesuai"
          ? o.dismissed
            ? "Tidak sesuai (diabaikan admin)"
            : "⚠ Data tidak sesuai"
          : o.status === "tidak_terbaca"
            ? "Lembar tidak terbaca jelas"
            : "Pemeriksaan otomatis gagal";
  return (
    <div className={`mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-xl px-3 py-2 text-sm ring-1 ${style}`}>
      <span className="font-semibold">{label}</span>
      {o && !busy && <span className="min-w-0 flex-1 truncate opacity-80">Terbaca: {o.summary}</span>}
      <div className="ml-auto flex gap-1.5">
        <button onClick={recheck} disabled={busy} className="rounded-lg bg-white/70 px-2 py-0.5 text-xs font-semibold ring-1 ring-current/20 hover:bg-white">
          Baca ulang
        </button>
        <button
          disabled={busy}
          onClick={async () => {
            if (!confirm("Tolak foto ini? Foto akan DIHAPUS dan wasit diminta mengirim ulang foto seri ini.")) return;
            setBusy(true);
            await requestResend(photo._id, reasonOf(photo)).catch((e) => alert((e as Error).message));
            setBusy(false);
          }}
          className="rounded-lg bg-red-600 px-2 py-0.5 text-xs font-semibold text-white hover:bg-red-700"
        >
          Minta kirim ulang
        </button>
      </div>
    </div>
  );
}

/** Popup "Data tidak sesuai" bila model ML membaca acara/seri/peserta yang berbeda dari seri ini. */
export function OcrMismatchPopup({
  heat,
  photos,
  heatKey,
  showPhoto,
}: {
  heat: HeatT;
  photos: PhotoT[];
  heatKey: string;
  showPhoto: (index: number) => void;
}) {
  useAutoCheck(photos, heatKey);
  const [closed, setClosed] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const bad = useMemo(
    () => photos.findIndex((p) => !p.rejected && p.ocr?.status === "tidak_sesuai" && !p.ocr.dismissed && !closed.has(p._id)),
    [photos, closed]
  );
  useEffect(() => setErr(""), [bad]);
  if (bad < 0) return null;
  const p = photos[bad];
  const o = p.ocr!;
  const close = () => setClosed((s) => new Set(s).add(p._id));

  async function act(fn: () => Promise<unknown>) {
    setBusy(true);
    setErr("");
    try {
      await fn();
      mutate(heatKey);
      mutate((k) => typeof k === "string" && k.startsWith("/api/heats"));
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink-950/60 p-4" role="dialog" aria-modal="true">
      <div className="w-full max-w-lg overflow-hidden rounded-2xl bg-white shadow-2xl">
        <div className="bg-red-600 px-5 py-3 text-white">
          <div className="font-display text-2xl font-bold uppercase tracking-wide">⚠ Data tidak sesuai</div>
          <div className="text-sm text-red-100">Foto {bad + 1} dari {photos.length} · dikirim {p.uploadedBy ?? "wasit"}</div>
        </div>
        <div className="space-y-3 px-5 py-4">
          <div>
            <div className="text-xs font-semibold uppercase tracking-wider text-ink-400">Dikirim ke</div>
            <div className="font-semibold">Acara {heat.eventNo} · {heat.eventName} · Seri {heat.heatNo}/{heat.heatTotal}</div>
          </div>
          <div>
            <div className="text-xs font-semibold uppercase tracking-wider text-ink-400">Terbaca di lembar juri</div>
            <div className="font-semibold text-red-700">{o.summary}</div>
          </div>
          {o.suggestedLabel && (
            <div className="rounded-xl bg-emerald-50 px-3 py-2 ring-1 ring-emerald-200">
              <div className="text-xs font-semibold uppercase tracking-wider text-emerald-700">Lebih cocok dengan</div>
              <div className="font-bold text-emerald-900">{o.suggestedLabel}</div>
            </div>
          )}
          {err && <div className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{err}</div>}
        </div>
        <div className="flex flex-wrap gap-2 border-t border-ink-100 bg-ink-50 px-5 py-3">
          <button
            disabled={busy}
            onClick={() => confirm("Foto ini akan DIHAPUS dan wasit diminta mengirim ulang. Lanjutkan?") && act(() => requestResend(p._id, reasonOf(p)))}
            className="w-full rounded-xl bg-red-600 px-3 py-2.5 font-semibold text-white hover:bg-red-700 disabled:opacity-60"
          >
            ⟳ Tolak (hapus) & minta wasit kirim ulang
          </button>
          {o.suggestedHeatId && (
            <button
              disabled={busy}
              onClick={() => act(() => api(`/api/photos/${p._id}`, { method: "PATCH", json: { heatId: o.suggestedHeatId } }))}
              className="flex-1 rounded-xl bg-emerald-600 px-3 py-2.5 font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
            >
              Pindahkan ke seri yang cocok
            </button>
          )}
          <button
            disabled={busy}
            onClick={() => {
              showPhoto(bad);
              close();
            }}
            className="rounded-xl bg-white px-3 py-2.5 font-semibold ring-1 ring-ink-200 hover:bg-ink-100"
          >
            Lihat foto
          </button>
          <button
            disabled={busy}
            onClick={() => act(() => api(`/api/photos/${p._id}/check`, { method: "PATCH" }))}
            className="rounded-xl bg-white px-3 py-2.5 font-semibold text-ink-600 ring-1 ring-ink-200 hover:bg-ink-100"
          >
            Abaikan, data benar
          </button>
        </div>
      </div>
    </div>
  );
}

/** Lencana "menunggu foto ulang" + batalkan permintaan. */
export function CancelResend({ heatId, heatKey }: { heatId: string; heatKey: string }) {
  const [busy, setBusy] = useState(false);
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-red-600 py-0.5 pl-2.5 pr-1 text-sm font-bold text-white">
      ⟳ Menunggu foto ulang dari wasit
      <button
        disabled={busy}
        onClick={async () => {
          if (!confirm("Batalkan permintaan foto ulang untuk seri ini?")) return;
          setBusy(true);
          await api(`/api/heats/${heatId}/resend`, { method: "DELETE" }).catch((e) => alert((e as Error).message));
          setBusy(false);
          mutate(heatKey);
        }}
        className="rounded-full bg-white/20 px-2 text-xs hover:bg-white/30"
      >
        Batalkan
      </button>
    </span>
  );
}

/** Admin mengganti foto (atau menambah foto bila belum ada). Model ML otomatis membaca foto baru. */
export function ReplacePhoto({ heatId, heatKey, photo }: { heatId: string; heatKey: string; photo?: PhotoT }) {
  const ref = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  async function onFile(f?: File | null) {
    if (!f) return;
    setBusy(true);
    setMsg("");
    try {
      // Kecilkan dulu di browser (sama seperti HP wasit); server mengecilkan lagi
      const { default: imageCompression } = await import("browser-image-compression");
      const small = await imageCompression(f, { maxWidthOrHeight: 1280, maxSizeMB: 0.25, initialQuality: 0.75, fileType: "image/jpeg", useWebWorker: true }).catch(() => f);
      const fd = new FormData();
      fd.append("file", small, "foto.jpg");
      if (photo) fd.append("replace", photo._id);
      const r = await fetch(`/api/heats/${heatId}/photos`, { method: "POST", body: fd });
      const d = (await r.json().catch(() => ({}))) as { error?: string };
      if (!r.ok) throw new Error(d.error || `Gagal (${r.status})`);
      setMsg(photo ? "Foto diganti · sedang dibaca ulang oleh sistem…" : "Foto ditambahkan · sedang dibaca oleh sistem…");
      mutate(heatKey);
      setTimeout(() => mutate(heatKey), 8000);
    } catch (e) {
      setMsg((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="mt-2 flex flex-wrap items-center gap-2 text-sm">
      <button
        disabled={busy}
        onClick={() => ref.current?.click()}
        className="rounded-lg bg-white px-3 py-1.5 font-semibold text-ink-700 shadow-sm ring-1 ring-ink-200 hover:bg-ink-50 disabled:opacity-60"
      >
        {busy ? "Mengunggah…" : photo ? "🔁 Ganti foto ini" : "➕ Tambah foto"}
      </button>
      {msg && <span className="text-ink-500">{msg}</span>}
      <input
        ref={ref}
        type="file"
        accept="image/*"
        hidden
        onChange={(e) => {
          onFile(e.target.files?.[0]);
          e.target.value = "";
        }}
      />
    </div>
  );
}
