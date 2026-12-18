# Web Bukti Foto Finish — Benteng Spirit Run Open 2026

Satu aplikasi untuk garis finis: **wasit** memotret tiap seri dari HP, **admin** memeriksa foto secara realtime,
mengisi waktu & KET. (DNS/DNF/DQ), lalu menandai seri selesai. Waktu yang disimpan langsung masuk ke
**Bagan BSR** (`https://bagan-bsr.vercel.app`), dan perubahan di Bagan ikut muncul di sini.

```
HP wasit ──foto──► Next.js (Vercel sin1) ──► Supabase Storage (file foto, bucket privat)
                        │   ▲                Supabase Postgres (seri, peserta, status, log)
admin ◄──realtime───────┘   │                Supabase Realtime tabel `live` (sinyal ke browser)
                            └──waktu & KET.──► Bagan BSR (POST /api/hasil)
                            ◄──peserta, seri, finalis── Bagan BSR (GET /api/hasil)
```

## Teknologi
- Next.js 15 (App Router) + TypeScript + Tailwind CSS 4
- Supabase (Singapura): Postgres (data) + Storage (foto) lewat kunci service role di server; browser hanya mendengarkan tabel `live`
- Login PIN per peran (cookie JWT), dibatasi 8 kali salah / 10 menit per IP
- Foto dikecilkan dua kali: di browser sebelum diunggah dan di server (sharp) sebelum disimpan (≤1280 px JPEG), antrean unggah offline (IndexedDB) dengan kirim ulang otomatis

## Menjalankan lokal
```bash
npm install
cp .env.example .env.local   # isi semua nilai (lihat bagian Supabase)
npm run seed:bagan           # impor 36 acara / 185 seri dari Bagan ke Supabase
npm run dev                  # http://localhost:3000
```
Tambahkan `COOKIE_SECURE=false` di `.env.local` jika membuka lewat `http://` (bukan https).

## Supabase
1. Buat project di region **Singapore (ap-southeast-1)**, sama dengan region fungsi Vercel (`vercel.json`).
2. Jalankan `supabase/schema.sql` (SQL Editor, atau `supabase db query --remote=<ref> -f supabase/schema.sql`).
   Skema membuat tabel (semua RLS), fungsi server, publikasi realtime tabel `live`, dan bucket privat `photos`.
3. Project settings → API: isi `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` (rahasia, hanya server),
   `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` (publik, hanya untuk realtime).
4. Project gratis dijeda otomatis setelah 7 hari tidak dipakai: aktifkan lagi dari dashboard sebelum lomba.

## Deploy ke Vercel
Hubungkan repo ini di Vercel lalu isi semua variabel dari `.env.example` di *Project → Settings → Environment Variables*.
Vercel tidak menjalankan proses latar, jadi sinkron dengan Bagan dipicu oleh browser petugas yang sedang terbuka
(`POST /api/bagan/sync?tick=1` dari layar admin tiap 30 detik, dikunci di database supaya tidak dobel). Waktu yang disimpan admin
langsung dikirim saat tombol simpan ditekan; bila Bagan tidak terjangkau, baris ditandai kuning dan dikirim ulang otomatis.

## Cek otomatis Lembar Juri Finish (machine learning, Python)
Setiap foto yang diunggah wasit dibaca oleh model ML di `api/ocr.py` (fungsi Python di Vercel):
RapidOCR dengan model deep learning PaddleOCR PP-OCRv3 (DBNet menemukan teks, CRNN membacanya),
dijalankan di CPU dengan ONNX Runtime. Server Next.js (`lib/ocr.ts`) lalu mencocokkan teks itu dengan data:
**Acara N**, **Seri X/Y**, nama acara, nomor dada, dan nama peserta, lalu memberi skor ke setiap seri.
Jika seri lain jauh lebih cocok daripada seri tujuan foto, admin melihat popup **Data tidak sesuai**
dengan pilihan *Pindahkan ke seri yang cocok*, *Lihat foto*, atau *Abaikan, data benar*;
kartu antrian juga diberi tanda merah.

**Minta kirim ulang:** admin bisa menekan *Minta wasit kirim ulang foto* (di popup atau di bawah foto).
Foto itu **dihapus** dari database dan penyimpanan (tercatat di riwayat), seri kembali "belum ada foto", dan semua HP wasit
menampilkan peringatan merah layar penuh, dengan bunyi dan getar, berisi seri yang harus difoto ulang beserta alasannya.
Peringatan tidak bisa ditutup sampai wasit membuka seri itu, dan hilang otomatis begitu foto baru terkirim.

Lokal: `python -m venv .venv && .venv/bin/pip install -r requirements.txt`, lalu
`.venv/bin/python scripts/ocr-dev.py` dan isi `OCR_URL=http://127.0.0.1:5328/api/ocr` di `.env.local`.

## Petugas & riwayat
- **Petugas** (`/admin/petugas`): admin menambah/menghapus nama wasit dan admin. Nama-nama ini yang muncul di halaman login
  (bila belum diisi dipakai nama bawaan Wasit 1–2 / Admin 1–3). PIN tetap satu per peran.
- **Riwayat** (`/admin/riwayat`): semua aktivitas (unggah, ganti, tolak, pindah foto, isi waktu, tandai selesai, kirim ke Bagan)
  beserta nama petugas dan waktunya; bisa disaring per petugas.
- **Ganti foto** (admin, di halaman seri): foto lama dihapus, foto baru disimpan dan otomatis dibaca ulang oleh model ML.
  Foto yang dipindah ke seri lain juga dibaca ulang.

## Data
- Peserta, lintasan, seri, klub, tim estafet & jadwal final: dari Bagan.
- Jam ± tiap seri: dari Lembar Juri Finish (PDF), disimpan di `data/jadwal-seri.json` (kunci `acara-seri`).
- Waktu wajib 2 desimal (`12,98` / `2:31,45`), disimpan persis seperti diketik dan dikirim ke Bagan dengan titik (`12.98`).
- Waktu dan KET. tidak boleh terisi bersamaan (sama seperti di Bagan).

## Halaman
| Halaman | Isi |
|---|---|
| `/` | Login (peran, nama, PIN) |
| `/wasit` | Daftar seri per acara, seri berikutnya ditandai |
| `/wasit/seri/[id]` | Ambil foto / galeri, daftar peserta, lanjut ke seri berikutnya |
| `/admin` | Antrian: Menunggu / Belum ada foto / Selesai, cari no. dada atau nama |
| `/admin/seri/[id]` | Foto besar (zoom), isi waktu & KET. → simpan & kirim ke Bagan, tandai selesai, pindah foto, riwayat. Pintasan ←/→, S, Esc |
| `/admin/rekap` | Papan status semua seri |
| `/api/export.csv` | Ekspor status semua seri |

## Skrip
- `npm run seed:bagan` — tarik ulang data dari Bagan (status & foto tetap). `-- --reset` menghapus SEMUA data & foto di Supabase dulu.
- `npm run test:time` — tes aturan format waktu.
- `npm run typecheck`
