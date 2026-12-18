# Web Bukti Foto Finish — Benteng Spirit Run Open 2026

Satu aplikasi untuk garis finis: **wasit** memotret tiap seri dari HP, **admin** memeriksa foto secara realtime,
mengisi waktu & KET. (DNS/DNF/DQ), lalu menandai seri selesai. Waktu yang disimpan langsung masuk ke
**Bagan BSR** (`https://bagan-bsr.vercel.app`), dan perubahan di Bagan ikut muncul di sini.

```
HP wasit ──foto──► Next.js (Vercel) ──► Firebase Storage (file foto)
                        │   ▲            Firestore (seri, peserta, status, log)
admin ◄──realtime───────┘   │            Firestore `live` (sinyal realtime ke browser)
                            └──waktu & KET.──► Bagan BSR (POST /api/hasil)
                            ◄──peserta, seri, finalis── Bagan BSR (GET /api/hasil)
```

## Teknologi
- Next.js 15 (App Router) + TypeScript + Tailwind CSS 4
- Firebase: Firestore (data) + Storage (foto) lewat Firebase Admin di server; browser hanya membaca koleksi `live`
- Login PIN per peran (cookie JWT), dibatasi 8 kali salah / 10 menit per IP
- Foto dikecilkan dua kali: di browser sebelum diunggah dan di server (sharp) sebelum disimpan (≤1280 px JPEG), antrean unggah offline (IndexedDB) dengan kirim ulang otomatis

## Menjalankan lokal
```bash
npm install
cp .env.example .env.local   # isi semua nilai (lihat bagian Firebase)
npm run seed:bagan           # impor 36 acara / 185 seri dari Bagan ke Firestore
npm run dev                  # http://localhost:3000
```
Tambahkan `COOKIE_SECURE=false` di `.env.local` jika membuka lewat `http://` (bukan https).

## Firebase
1. Buat project, aktifkan **Firestore** (mode production) dan **Storage** (perlu paket Blaze; pemakaian lomba ini masih di bawah kuota gratis).
2. Pasang aturan: `npx firebase-tools deploy --only firestore:rules,storage` (file `firestore.rules`, `storage.rules`).
3. Project settings → Service accounts → *Generate new private key* → isi JSON-nya ke `FIREBASE_SERVICE_ACCOUNT`.
4. Project settings → Your apps → Web app → salin `apiKey`, `projectId`, `appId` ke `NEXT_PUBLIC_FIREBASE_*`.

## Deploy ke Vercel
Hubungkan repo ini di Vercel lalu isi semua variabel dari `.env.example` di *Project → Settings → Environment Variables*.
Vercel tidak menjalankan proses latar, jadi sinkron dengan Bagan dipicu oleh browser petugas yang sedang terbuka
(`POST /api/bagan/sync?tick=1` tiap 15 detik, dikunci di Firestore supaya tidak dobel). Waktu yang disimpan admin
langsung dikirim saat tombol simpan ditekan; bila Bagan tidak terjangkau, baris ditandai kuning dan dikirim ulang otomatis.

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
- `npm run seed:bagan` — tarik ulang data dari Bagan (status & foto tetap). `-- --reset` menghapus SEMUA data Firestore dulu.
- `npm run test:time` — tes aturan format waktu.
- `npm run typecheck`
