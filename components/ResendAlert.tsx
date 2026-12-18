"use client";
import { useEffect, useRef } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useLive } from "@/lib/client/live";
import { beep } from "@/lib/client/beep";
import type { ResendItem } from "@/lib/client/types";
import { shortDistance } from "@/lib/client/format";

const jam = (iso: string) => new Date(iso).toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" }).replace(":", ".");

/**
 * Peringatan untuk wasit: admin meminta foto ulang.
 * Di luar seri yang diminta → layar penuh (tidak bisa ditutup) sampai wasit membuka seri itu.
 * Di halaman seri yang diminta → pita merah di atas; hilang otomatis setelah foto baru terkirim.
 */
export function ResendAlert() {
  const path = usePathname();
  const router = useRouter();
  const { data } = useLive<ResendItem[]>("/api/resend");
  const seen = useRef<Set<string>>(new Set());
  const list = data ?? [];

  useEffect(() => {
    let fresh = false;
    for (const r of list) {
      const k = `${r.heatId}@${r.at}`;
      if (!seen.current.has(k)) {
        seen.current.add(k);
        fresh = true;
      }
    }
    if (fresh) {
      beep();
      setTimeout(beep, 400);
      navigator.vibrate?.([300, 150, 300, 150, 300]);
    }
  }, [list]);

  if (!list.length) return null;
  const here = list.find((r) => path === `/wasit/seri/${r.heatId}`);

  if (here) {
    return (
      <div className="bg-red-600 px-4 py-3 text-white">
        <div className="font-display text-xl font-bold uppercase tracking-wide">⟳ Admin minta foto ulang</div>
        <div className="text-sm text-red-50">{here.reason}</div>
        <div className="mt-1 text-sm font-semibold">Tekan AMBIL FOTO dan potret ulang lembar juri seri ini.</div>
      </div>
    );
  }

  const r = list[0];
  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-red-700 text-white" role="alertdialog" aria-modal="true">
      <div className="flex flex-1 flex-col items-center justify-center px-6 text-center">
        <div className="animate-pulse text-7xl">⚠</div>
        <div className="mt-2 font-display text-4xl font-extrabold uppercase tracking-wide">Kirim ulang foto</div>
        <div className="mt-1 text-red-100">Diminta {r.by} · {jam(r.at)}</div>
        <div className="mt-6 w-full max-w-sm rounded-2xl bg-white/10 px-4 py-4 ring-1 ring-white/25">
          <div className="text-sm font-semibold uppercase tracking-widest text-red-100">Acara {r.eventNo}</div>
          <div className="font-display text-2xl font-bold uppercase">{shortDistance(r.eventName)}</div>
          <div className="font-display text-5xl font-extrabold">
            Seri {r.heatNo}
            <span className="text-red-200">/{r.heatTotal}</span>
          </div>
          {r.scheduled && <div className="text-red-100">± {r.scheduled}</div>}
        </div>
        <div className="mt-4 max-w-sm text-sm text-red-50">Alasan: {r.reason}</div>
        {list.length > 1 && <div className="mt-2 text-sm font-semibold text-red-100">+ {list.length - 1} seri lain juga harus difoto ulang</div>}
      </div>
      <div className="px-5 pb-6">
        <button
          onClick={() => router.push(`/wasit/seri/${r.heatId}`)}
          className="w-full rounded-2xl bg-white py-5 font-display text-2xl font-extrabold uppercase tracking-wide text-red-700 shadow-xl active:bg-red-50"
        >
          📷 Kirim ulang sekarang
        </button>
      </div>
    </div>
  );
}
