"use client";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useBaganTick, useLive, useStream } from "@/lib/client/live";
import type { Me } from "@/lib/client/types";
import { ConnDot, LogoutButton } from "@/components/ui";
import { BrandTitle, LaneStripe } from "@/components/Brand";
import { beep } from "@/lib/client/beep";

interface Toast {
  id: number;
  text: string;
}

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const { data: me } = useLive<Me>("/api/auth/me", { refreshInterval: 0 });
  const [sound, setSound] = useState(true);
  const [toasts, setToasts] = useState<Toast[]>([]);

  useEffect(() => setSound(localStorage.getItem("bsr_sound") !== "0"), []);

  const onEvent = useCallback(
    (type: string, data: Record<string, unknown>) => {
      if (type !== "photo.added") return;
      if (sound) beep();
      const t = { id: Date.now() + Math.random(), text: `📷 Foto baru · ${data.label ?? ""} (${data.by ?? ""})` };
      setToasts((x) => [...x.slice(-3), t]);
      setTimeout(() => setToasts((x) => x.filter((y) => y.id !== t.id)), 5000);
    },
    [sound]
  );
  useStream(onEvent);
  useBaganTick();

  const nav = [
    { href: "/admin", label: "Antrian" },
    { href: "/admin/rekap", label: "Papan status" },
    { href: "/admin/riwayat", label: "Riwayat" },
    { href: "/admin/petugas", label: "Petugas" },
  ];

  return (
    <div className="min-h-dvh">
      <header className="sticky top-0 z-30 bg-ink-900 text-white shadow-lg shadow-ink-950/20">
        <div className="mx-auto flex max-w-[1600px] flex-wrap items-center gap-x-6 gap-y-2 px-5 py-2.5">
          <Link href="/admin">
            <BrandTitle sub="Foto finish · Admin" />
          </Link>
          <nav className="flex gap-1">
            {nav.map((n) => (
              <Link
                key={n.href}
                href={n.href}
                className={`rounded-lg px-3 py-1.5 text-sm font-semibold transition ${
                  (n.href === "/admin" ? path === "/admin" || path.startsWith("/admin/seri") : path.startsWith(n.href))
                    ? "bg-white text-ink-900"
                    : "text-ink-200 hover:bg-white/10 hover:text-white"
                }`}
              >
                {n.label}
              </Link>
            ))}
            <a href="/api/export.csv" className="rounded-lg px-3 py-1.5 text-sm font-semibold text-ink-200 hover:bg-white/10 hover:text-white">
              Ekspor CSV
            </a>
          </nav>
          <div className="ml-auto flex items-center gap-3">
            <ConnDot />
            <button
              onClick={() => {
                const v = !sound;
                setSound(v);
                localStorage.setItem("bsr_sound", v ? "1" : "0");
                if (v) beep();
              }}
              className="rounded-lg px-2.5 py-1.5 text-sm text-ink-200 ring-1 ring-white/15 hover:bg-white/10"
              title="Bunyi notifikasi foto baru"
            >
              {sound ? "🔔 Bunyi" : "🔕 Senyap"}
            </button>
            <span className="flex items-center gap-2 rounded-full bg-white/10 py-1 pl-1 pr-3 text-sm font-semibold">
              <span className="flex h-6 w-6 items-center justify-center rounded-full bg-track-500 font-display text-xs">{me?.name?.slice(-1)}</span>
              {me?.name}
            </span>
            <LogoutButton />
          </div>
        </div>
        <LaneStripe />
      </header>
      {children}
      <div className="pointer-events-none fixed bottom-4 right-4 z-50 flex flex-col gap-2">
        {toasts.map((t) => (
          <div key={t.id} className="card-in rounded-xl border-l-4 border-track-500 bg-ink-900 px-4 py-3 font-medium text-white shadow-xl shadow-ink-950/30">
            {t.text}
          </div>
        ))}
      </div>
    </div>
  );
}
