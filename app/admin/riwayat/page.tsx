"use client";
import { useMemo, useState } from "react";
import Link from "next/link";
import { useLive } from "@/lib/client/live";
import { ACTION_LABEL } from "@/lib/client/actions";

interface Row {
  _id: string;
  heatId: string | null;
  heatLabel: string;
  actor: string;
  action: string;
  detail: string;
  at: string;
}

const waktu = (iso: string) =>
  new Date(iso).toLocaleString("id-ID", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit", second: "2-digit" });

export default function RiwayatPage() {
  const [actor, setActor] = useState("");
  const { data } = useLive<Row[]>(`/api/logs?limit=400${actor ? `&actor=${encodeURIComponent(actor)}` : ""}`);
  const { data: all } = useLive<Row[]>("/api/logs?limit=500");
  const actors = useMemo(() => [...new Set((all ?? []).map((r) => r.actor))].sort(), [all]);

  return (
    <main className="mx-auto max-w-[1200px] px-5 py-5">
      <div className="mb-4 flex flex-wrap items-end gap-3">
        <div className="flex-1">
          <h1 className="font-display text-3xl font-bold uppercase">Riwayat aktivitas</h1>
          <p className="text-ink-500">Siapa melakukan apa dan kapan: unggah, ganti, tolak, pindah foto, isi waktu, tandai selesai.</p>
        </div>
        <select value={actor} onChange={(e) => setActor(e.target.value)} className="rounded-xl border-2 border-ink-100 bg-white px-3 py-2 font-semibold">
          <option value="">Semua petugas</option>
          {actors.map((a) => (
            <option key={a}>{a}</option>
          ))}
        </select>
      </div>
      <div className="card overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-ink-900 text-left text-xs uppercase tracking-wider text-ink-200">
            <tr>
              <th className="px-3 py-2">Waktu</th>
              <th className="px-3 py-2">Petugas</th>
              <th className="px-3 py-2">Aktivitas</th>
              <th className="px-3 py-2">Seri</th>
              <th className="px-3 py-2">Keterangan</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-ink-50">
            {(data ?? []).map((r) => (
              <tr key={r._id} className="align-top hover:bg-ink-50/60">
                <td className="whitespace-nowrap px-3 py-2 font-mono text-ink-500">{waktu(r.at)}</td>
                <td className="whitespace-nowrap px-3 py-2 font-semibold">{r.actor}</td>
                <td className="whitespace-nowrap px-3 py-2">{ACTION_LABEL[r.action] ?? r.action}</td>
                <td className="px-3 py-2">
                  {r.heatId ? (
                    <Link href={`/admin/seri/${r.heatId}`} className="text-track-700 hover:underline">
                      {r.heatLabel}
                    </Link>
                  ) : (
                    <span className="text-ink-500">{r.heatLabel}</span>
                  )}
                </td>
                <td className="px-3 py-2 text-ink-600">{r.detail}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {data && data.length === 0 && <p className="px-4 py-6 text-center text-ink-400">Belum ada aktivitas</p>}
      </div>
    </main>
  );
}
