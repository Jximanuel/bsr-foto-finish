"use client";
import type { EntryT, HeatT } from "@/lib/client/types";
import { clock } from "@/lib/client/format";

/** Status sinkron seri ini dengan Bagan. */
export function BaganStatus({ heat, entries }: { heat: HeatT; entries: EntryT[] }) {
  const pending = entries.filter((e) => e.baganPending).length;
  if (heat.baganError && pending)
    return <div className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-800">⚠ {pending} baris belum terkirim ke Bagan: {heat.baganError}. Dicoba ulang otomatis.</div>;
  if (pending) return <div className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">⏳ {pending} baris menunggu terkirim ke Bagan…</div>;
  if (heat.baganSyncedAt) return <div className="text-sm text-emerald-700">✓ Tersinkron dengan Bagan · {clock(heat.baganSyncedAt)}</div>;
  return null;
}
