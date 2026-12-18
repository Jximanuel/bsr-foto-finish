"use client";
import { useRouter } from "next/navigation";
import { STATUS_LABEL, type HeatStatus } from "@/lib/constants";
import { api } from "@/lib/client/fetcher";
import { useStream } from "@/lib/client/live";

export const STATUS_DOT: Record<HeatStatus | "late", string> = {
  no_photo: "bg-ink-300",
  pending: "bg-amber-400",
  done: "bg-emerald-500",
  late: "bg-red-500",
};

export const STATUS_BADGE: Record<HeatStatus | "late", string> = {
  no_photo: "bg-ink-50 text-ink-600 ring-ink-200",
  pending: "bg-amber-50 text-amber-900 ring-amber-300",
  done: "bg-emerald-50 text-emerald-800 ring-emerald-300",
  late: "bg-red-50 text-red-800 ring-red-300",
};

export function StatusBadge({ status, late }: { status: HeatStatus; late?: boolean }) {
  const k = late ? "late" : status;
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-sm font-semibold ring-1 ring-inset ${STATUS_BADGE[k]}`}>
      <span className={`h-2 w-2 rounded-full ${STATUS_DOT[k]}`} />
      {late ? "Terlambat" : STATUS_LABEL[status]}
    </span>
  );
}

export function ConnDot() {
  const ok = useStream();
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-bold uppercase tracking-wider ${ok ? "bg-emerald-400/15 text-emerald-300" : "bg-red-400/15 text-red-300"}`}
      title={ok ? "Realtime tersambung" : "Menyambung ulang… (data tetap diperbarui tiap 5 detik)"}
    >
      <span className={`h-2 w-2 rounded-full ${ok ? "bg-emerald-400" : "animate-pulse bg-red-400"}`} />
      {ok ? "Live" : "Offline"}
    </span>
  );
}

export function LogoutButton({ className = "" }: { className?: string }) {
  const router = useRouter();
  return (
    <button
      className={`rounded-lg px-3 py-1.5 text-sm font-medium text-ink-200 ring-1 ring-white/15 hover:bg-white/10 hover:text-white ${className}`}
      onClick={async () => {
        await api("/api/auth/logout", { method: "POST" });
        router.replace("/");
      }}
    >
      Keluar
    </button>
  );
}

export function Spinner({ className = "" }: { className?: string }) {
  return <span className={`inline-block h-5 w-5 animate-spin rounded-full border-2 border-current border-t-transparent ${className}`} />;
}

export function Empty({ children }: { children: React.ReactNode }) {
  return <div className="col-span-full rounded-2xl border border-dashed border-ink-200 bg-white/60 py-14 text-center text-ink-400">{children}</div>;
}
