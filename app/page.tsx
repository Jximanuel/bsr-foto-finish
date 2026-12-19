"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import type { Role } from "@/lib/constants";
import { api } from "@/lib/client/fetcher";
import { Spinner } from "@/components/ui";
import { BrandMark } from "@/components/Brand";

export default function LoginPage() {
  const router = useRouter();
  const [role, setRole] = useState<Role>("wasit");
  const [name, setName] = useState("");
  const [pin, setPin] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api<{ role: Role }>("/api/auth/me")
      .then((me) => router.replace(me.role === "admin" ? "/admin" : "/wasit"))
      .catch(() => {});
    const last = localStorage.getItem("bsr_last_login");
    if (last) {
      try {
        const v = JSON.parse(last);
        setRole(v.role);
        setName(v.name);
      } catch {}
    }
  }, [router]);

  // Saran nama yang pernah dipakai (nama tetap diketik sendiri sebagai penanda)
  const [staff, setStaff] = useState<{ wasit: string[]; admin: string[] }>({ wasit: [], admin: [] });
  useEffect(() => {
    api<{ wasit: string[]; admin: string[] }>("/api/staff").then(setStaff).catch(() => {});
  }, []);
  const names = staff[role];
  const q = name.trim().toLowerCase();
  const hints = names.filter((n) => n.toLowerCase() !== q && (!q || n.toLowerCase().includes(q))).slice(0, 6);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setErr("");
    if (name.trim().length < 2) return setErr("Isi nama Anda terlebih dahulu");
    setBusy(true);
    try {
      await api("/api/auth/login", { method: "POST", json: { role, name: name.trim(), pin } });
      localStorage.setItem("bsr_last_login", JSON.stringify({ role, name: name.trim() }));
      router.replace(role === "admin" ? "/admin" : "/wasit");
    } catch (e) {
      setErr((e as Error).message);
      setBusy(false);
    }
  }

  return (
    <main className="track-surface relative flex min-h-dvh items-center justify-center overflow-hidden px-5 py-10">
      <div className="lane-lines pointer-events-none absolute inset-0" aria-hidden />
      <div className="pointer-events-none absolute -right-10 top-1/2 hidden -translate-y-1/2 select-none font-display text-[22rem] font-extrabold leading-none text-white/[0.03] lg:block" aria-hidden>
        19.12
      </div>

      <div className="relative grid w-full max-w-5xl items-center gap-10 lg:grid-cols-[1.1fr_1fr]">
        <section className="text-white">
          <div className="flex items-center gap-3">
            <BrandMark size={52} />
            <div className="text-xs font-semibold uppercase tracking-[0.22em] text-track-300">PASI Kota Tangerang</div>
          </div>
          <h1 className="mt-6 font-display text-5xl font-extrabold uppercase leading-[0.95] tracking-tight sm:text-6xl">
            Benteng Spirit Run
            <span className="block text-track-400">Open 2026</span>
          </h1>
          <p className="mt-4 max-w-md text-lg text-ink-200">
            Bukti foto finish tiap seri. Wasit memotret dari garis finis, admin memeriksa secara langsung dan mengisi waktu yang otomatis masuk ke Bagan.
          </p>
          <dl className="mt-8 grid max-w-md grid-cols-3 gap-3">
            {[
              ["Sabtu", "19 Des 2026"],
              ["Lokasi", "Stadion Benteng Reborn"],
              ["Seri", "175 seri · 30 acara"],
            ].map(([k, v]) => (
              <div key={k} className="rounded-xl bg-white/[0.06] px-3 py-2.5 ring-1 ring-white/10">
                <dt className="text-[11px] font-semibold uppercase tracking-wider text-ink-300">{k}</dt>
                <dd className="mt-0.5 text-sm font-semibold leading-tight text-white">{v}</dd>
              </div>
            ))}
          </dl>
        </section>

        <form onSubmit={submit} className="overflow-hidden rounded-3xl bg-white shadow-2xl shadow-black/30">
          <div className="lanes h-1.5" />
          <div className="space-y-6 p-6 sm:p-8">
            <div>
              <h2 className="font-display text-3xl font-bold uppercase tracking-tight text-ink-900">Masuk petugas</h2>
              <p className="text-sm text-ink-500">Pilih peran, ketik nama Anda, lalu masukkan PIN.</p>
            </div>
            <div>
              <div className="mb-2 text-sm font-semibold text-ink-700">Peran</div>
              <div className="grid grid-cols-2 gap-2 rounded-2xl bg-ink-50 p-1.5">
                {(["wasit", "admin"] as Role[]).map((r) => (
                  <button
                    type="button"
                    key={r}
                    onClick={() => setRole(r)}
                    className={`rounded-xl px-3 py-3 text-left transition ${role === r ? "bg-white shadow-sm ring-1 ring-ink-100" : "text-ink-500 hover:text-ink-800"}`}
                  >
                    <span className={`block font-semibold ${role === r ? "text-ink-900" : ""}`}>{r === "wasit" ? "📷 Wasit finish" : "🖥️ Admin"}</span>
                    <span className="block text-xs text-ink-400">{r === "wasit" ? "Unggah foto dari HP" : "Cek foto & isi waktu"}</span>
                  </button>
                ))}
              </div>
            </div>
            <div>
              <label htmlFor="nama" className="mb-2 block text-sm font-semibold text-ink-700">
                Nama Anda <span className="font-normal text-ink-400">— tercatat di setiap foto & perubahan</span>
              </label>
              <input
                id="nama"
                value={name}
                onChange={(e) => setName(e.target.value)}
                autoComplete="name"
                autoCapitalize="words"
                maxLength={40}
                required
                placeholder={role === "wasit" ? "mis. Budi Santoso" : "mis. Rina"}
                className="w-full rounded-xl border-2 border-ink-100 bg-ink-50 px-4 py-3 text-lg font-semibold outline-none transition focus:border-track-500 focus:bg-white"
              />
              {hints.length > 0 && (
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {hints.map((n) => (
                    <button
                      type="button"
                      key={n}
                      onClick={() => setName(n)}
                      className="rounded-full border border-ink-200 px-3 py-1 text-sm font-medium text-ink-600 transition hover:border-track-500 hover:text-track-700"
                    >
                      {n}
                    </button>
                  ))}
                </div>
              )}
            </div>
            <label className="block">
              <div className="mb-2 text-sm font-semibold text-ink-700">PIN {role === "wasit" ? "wasit" : "admin"}</div>
              <input
                type="password"
                inputMode="numeric"
                autoComplete="current-password"
                value={pin}
                onChange={(e) => setPin(e.target.value)}
                className="w-full rounded-xl border-2 border-ink-100 bg-ink-50 px-4 py-3 text-center font-display text-3xl tracking-[0.6em] outline-none transition focus:border-track-500 focus:bg-white"
                placeholder="••••"
              />
            </label>
            {err && <div className="rounded-xl bg-red-50 px-3 py-2 text-sm font-medium text-red-700 ring-1 ring-red-200">{err}</div>}
            <button
              disabled={busy}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-track-600 py-4 font-display text-xl font-bold uppercase tracking-wider text-white shadow-lg shadow-track-600/30 transition hover:bg-track-700 disabled:opacity-60"
            >
              {busy && <Spinner />} Masuk
            </button>
          </div>
        </form>
      </div>
    </main>
  );
}
