"use client";
import { useState } from "react";
import { mutate } from "swr";
import { useLive } from "@/lib/client/live";
import { api } from "@/lib/client/fetcher";

interface StaffRow {
  _id: string;
  name: string;
  role: "wasit" | "admin";
  createdBy?: string;
  createdAt?: string;
}
interface StaffRes {
  staff: StaffRow[];
  wasit: string[];
  admin: string[];
}
const KEY = "/api/staff?full=1";

export default function PetugasPage() {
  const { data } = useLive<StaffRes>(KEY);
  const [name, setName] = useState("");
  const [role, setRole] = useState<"wasit" | "admin">("wasit");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  async function add(e: React.FormEvent) {
    e.preventDefault();
    setErr("");
    setBusy(true);
    try {
      await api("/api/staff", { method: "POST", json: { name, role } });
      setName("");
      mutate(KEY);
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function del(s: StaffRow) {
    if (!confirm(`Hapus ${s.name} dari daftar ${s.role}?`)) return;
    try {
      await api(`/api/staff?id=${encodeURIComponent(s._id)}`, { method: "DELETE" });
      mutate(KEY);
    } catch (e) {
      alert((e as Error).message);
    }
  }

  const col = (r: "wasit" | "admin") => {
    const list = (data?.staff ?? []).filter((s) => s.role === r);
    return (
      <section className="card overflow-hidden">
        <div className="flex items-center justify-between bg-ink-900 px-4 py-2.5 text-white">
          <h2 className="font-display text-xl font-bold uppercase tracking-wide">{r === "wasit" ? "📷 Wasit finish" : "🖥️ Admin"}</h2>
          <span className="text-sm text-ink-300">{list.length} nama</span>
        </div>
        {list.length === 0 ? (
          <p className="px-4 py-4 text-sm text-ink-500">
            Belum ada nama. Halaman login memakai nama bawaan: <b>{(data?.[r] ?? []).join(", ")}</b>
          </p>
        ) : (
          <ul className="divide-y divide-ink-50">
            {list.map((s) => (
              <li key={s._id} className="flex items-center gap-3 px-4 py-2.5">
                <span className="flex-1 font-semibold">{s.name}</span>
                {s.createdBy && <span className="text-xs text-ink-400">ditambah {s.createdBy}</span>}
                <button onClick={() => del(s)} className="rounded-lg px-2 py-1 text-sm text-red-600 hover:bg-red-50">
                  Hapus
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
    );
  };

  return (
    <main className="mx-auto max-w-[1000px] px-5 py-5">
      <h1 className="font-display text-3xl font-bold uppercase">Petugas</h1>
      <p className="mb-4 text-ink-500">
        Nama di sini muncul di halaman login. Setiap unggah foto, isi waktu, tandai selesai, tolak, pindah, dan ganti foto
        tercatat atas nama petugas yang login (lihat menu <b>Riwayat</b>). PIN tetap satu per peran.
      </p>
      <form onSubmit={add} className="card mb-5 flex flex-wrap items-end gap-3 px-4 py-4">
        <label className="min-w-[220px] flex-1">
          <div className="mb-1 text-sm font-semibold text-ink-700">Nama petugas</div>
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="mis. Budi Santoso"
            maxLength={40}
            className="w-full rounded-xl border-2 border-ink-100 px-3 py-2.5 outline-none focus:border-track-500"
          />
        </label>
        <div>
          <div className="mb-1 text-sm font-semibold text-ink-700">Peran</div>
          <div className="flex rounded-xl bg-ink-50 p-1">
            {(["wasit", "admin"] as const).map((r) => (
              <button
                type="button"
                key={r}
                onClick={() => setRole(r)}
                className={`rounded-lg px-4 py-2 font-semibold ${role === r ? "bg-white shadow-sm ring-1 ring-ink-100" : "text-ink-500"}`}
              >
                {r === "wasit" ? "Wasit" : "Admin"}
              </button>
            ))}
          </div>
        </div>
        <button disabled={busy || name.trim().length < 2} className="rounded-xl bg-track-600 px-5 py-2.5 font-semibold text-white hover:bg-track-700 disabled:opacity-50">
          + Tambah
        </button>
        {err && <div className="w-full text-sm text-red-600">{err}</div>}
      </form>
      <div className="grid gap-5 md:grid-cols-2">
        {col("wasit")}
        {col("admin")}
      </div>
    </main>
  );
}
