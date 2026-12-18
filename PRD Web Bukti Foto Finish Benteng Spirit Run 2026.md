# PRD Web Bukti Foto Finish — Benteng Spirit Run Open 2026

Dec 18, 2026 · @pavelemmanuel

## Ringkasan

Web ini menjadi satu tempat bagi wasit finish untuk mengunggah foto finish per seri, dan 3 admin melihatnya secara realtime lalu menandai seri yang sudah selesai diproses. Foto menjadi bukti penentuan juara, dan waktu dicatat apa adanya sampai 2 angka di belakang koma (12,98 tetap 12,98).

Lomba: **Benteng Spirit Run Open 2026**, Sabtu 19 Desember 2026, Stadion Benteng Reborn, Kota Tangerang (PASI Kota Tangerang). Lomba berlangsung besok, jadi PRD ini dibagi menjadi MVP yang bisa dibangun dan dites hari ini, serta pengembangan setelahnya.

### Masalah

- Wasit finish mengirim foto finish (posisi anak saat menyentuh garis) sebagai bukti juara, tetapi lewat chat pribadi atau grup foto sering **terlewat**, tertimbun, atau tidak jelas milik seri mana.
- Ada sekitar **185 seri** dalam satu hari (contoh: 30 m TK Putra saja 16 seri, 60 m SD 5-6 Putra 17 seri), dengan jeda antarseri 1-2 menit. Tanpa daftar seri yang jelas, admin tidak tahu seri mana yang belum punya foto.
- Lebih dari satu admin bekerja bersamaan, sehingga perlu tanda siapa sudah memproses seri apa agar tidak dobel atau terlewat.
- Waktu kadang dibulatkan saat ditulis ulang (12,98 jadi 13), padahal untuk menentukan finalis (8 waktu terbaik dari semua seri) selisih 0,01 detik menentukan.

## Tujuan dan batasan

**Tujuan**

1. Setiap seri yang selesai lari punya minimal 1 foto finish di web, terhubung ke acara dan nomor serinya.
2. Ketiga admin melihat foto baru dalam hitungan detik tanpa refresh halaman.
3. Admin bisa menandai seri **Selesai**, dan semua admin langsung melihat status itu.
4. Waktu tersimpan persis seperti yang diketik wasit (string 2 desimal), tanpa pembulatan di mana pun.

**Bukan bagian dari MVP**

- Pembacaan waktu otomatis dari foto (OCR/AI) dan integrasi alat photo finish.
- Halaman hasil untuk publik, cetak sertifikat, atau pendaftaran peserta.
- Aplikasi mobile native; cukup web yang nyaman dibuka di HP.

**Metrik sukses (hari lomba)**

| Metrik | Target |
| --- | --- |
| Seri tanpa foto saat acara berakhir | 0 |
| Jeda foto diunggah sampai muncul di layar admin | di bawah 3 detik |
| Waktu yang berubah dari tulisan wasit | 0 |
| Seri diproses dobel oleh 2 admin | 0 |

## Pengguna dan peran

Ada dua peran: wasit finish (mengunggah) dan admin (membaca dan menandai). Login cukup dengan PIN per peran, tanpa pendaftaran akun, agar cepat dipakai di lapangan.

| Peran | Jumlah | Perangkat | Bisa melakukan |
| --- | --- | --- | --- |
| Wasit finish | 1-2 orang | HP di garis finish | Pilih acara dan seri, ambil/unggah foto, isi urutan dan waktu per lintasan, isi KET. (DNS/DNF/DQ) |
| Admin | 3 orang | Laptop di sekretariat | Lihat semua seri dan foto realtime, buka foto besar, koreksi waktu, tandai Selesai atau batalkan, lihat siapa yang menandai |
| Super admin (opsional) | 1 orang | Laptop | Impor data seri dan peserta, ganti PIN, ekspor hasil CSV |

Setiap aksi menyimpan nama pengisi (misalnya “Admin 1”, “Admin 2”, “Admin 3”) yang dipilih saat login, supaya jelas siapa mengunggah dan siapa menandai selesai.

## Struktur data lomba

Data mengikuti lembar “Juri Finish & Pencatat Waktu”: **Acara → Seri → Baris lintasan**. Satu seri = satu lembar juri = satu kartu di web, berlabel seperti di PDF, misalnya “Acara 9 · 30 m TK Putra · Seri 3/16”.

| Level | Isi dari PDF | Contoh |
| --- | --- | --- |
| Acara | Nomor, jarak, jenjang, putra/putri, jenis (Final langsung, Final waktu gabungan, Penyisihan, Final, Estafet), jam | Acara 7 · 30 Meter TK Putri · Penyisihan · 08.30 |
| Seri | Nomor seri / total seri, jam perkiraan | Seri 1/8 (08.30), Seri 2/8 (08.32) |
| Baris lintasan | Lintasan, no. dada, nama atlet atau tim estafet (4 no. dada + 4 nama), klub/sekolah | Lint. 2 · 99 · SHEZA MARYAM SHAZWANI · ATHLETICS TANGERANG CITY |
| Hasil per baris | Urutan, waktu, KET. | Urutan 1 · 5,43 · (kosong) |
| Kaki lembar | Jam start, juri finish, pencatat waktu | 08.31 · nama juri · nama pencatat |

Jumlah total sekitar **185 seri**: 173 seri penyisihan/final langsung/estafet dan 12 lembar Final (Acara 15, 16, 18, 19, 23-30) yang pesertanya baru diisi setelah penyisihan.

Catatan dari PDF yang harus didukung:

- **800 m** memakai 2 atlet per lintasan (mis. lintasan 1 diisi no. 662 dan 665), jadi kunci baris = seri + no. dada, bukan lintasan saja.
- **Sprint penyisihan** memakai lintasan 2-7; **estafet** dan **final** memakai lintasan 1-8.
- Lintasan “(kosong)” tetap tampil tapi tidak perlu diisi.
- Satu atlet bisa ikut beberapa acara (mis. no. 662 di Acara 1, Acara 11, dan estafet), jadi atlet disimpan sekali dan dihubungkan ke banyak seri.
- **Lembar Final** diisi otomatis dari 8 waktu terbaik semua seri penyisihan acara terkait, lalu admin mengonfirmasi pembagian lintasannya.

**Impor data:** MVP memakai file seed (JSON/CSV) hasil ekstraksi PDF sekali jalan oleh panitia, bukan parsing PDF di dalam web. Ini paling aman untuk lomba besok.

## Fitur dan alur kerja

Setiap seri punya satu status yang dilihat semua orang: **Belum ada foto → Menunggu diproses → Selesai**. Status berubah otomatis saat foto masuk, dan berubah ke Selesai saat admin mengklik.

*Diagram: Foto dari wasit sampai ke 3 admin dalam hitungan detik (alur realtime · wasit, server, 3 admin)*

Satu unggahan wasit langsung muncul di ketiga layar admin; klik Tandai selesai dari salah satu admin juga langsung terlihat oleh dua admin lainnya.

### Fitur MVP

| ID | Fitur | Peran | Kriteria diterima |
| --- | --- | --- | --- |
| F1 | Login PIN + pilih nama | Semua | PIN wasit dan PIN admin berbeda; nama tersimpan di perangkat sampai logout |
| F2 | Daftar acara dan seri | Semua | Dikelompokkan per acara, label “Seri 3/16” dan jam, ada filter status dan kotak cari (no. dada, nama, nomor acara) |
| F3 | Unggah foto finish | Wasit | Dari kamera HP atau galeri, boleh lebih dari 1 foto per seri, dikompres di HP (maks. \~1600 px), progres unggah terlihat, gagal = bisa ulang |
| F4 | Isi hasil per lintasan | Wasit, Admin | Kolom urutan, waktu (format 12,98), KET. (DNS/DNF/DQ + alasan), jam start, nama juri dan pencatat |
| F5 | Antrian realtime admin | Admin | Kartu seri baru muncul di atas tanpa refresh, dengan bunyi/notifikasi kecil dan penanda “Baru” |
| F6 | Tampilan foto besar | Admin | Klik foto untuk zoom penuh layar, geser antarfoto, foto tidak dikompres ulang |
| F7 | Tandai Selesai | Admin | Satu klik; tercatat oleh siapa dan jam berapa; bisa dibatalkan; tampil di semua admin dalam 3 detik |
| F8 | Penanda sedang dibuka | Admin | Kartu yang sedang dibuka admin lain menampilkan “Sedang dicek Admin 2” agar tidak dobel |
| F9 | Rekap acara | Admin | Per acara: berapa seri belum ada foto, menunggu, selesai; ranking waktu gabungan semua seri |
| F10 | Ekspor CSV | Admin | Semua hasil, waktu sebagai teks persis seperti diinput |

### Alur wasit finish

1. Buka web di HP, masukkan PIN wasit, pilih nama.
2. Pilih acara, lalu seri yang baru selesai (seri berikutnya dalam jadwal disorot otomatis).
3. Tekan **Ambil foto** atau **Pilih dari galeri**; foto langsung terunggah.
4. Isi urutan dan waktu per lintasan jika sudah ada, atau biarkan untuk diisi admin.
5. Tekan **Kirim**. Status seri menjadi Menunggu diproses.

### Alur admin

1. Buka web di laptop, masukkan PIN admin, pilih Admin 1/2/3.
2. Halaman antrian menampilkan seri berstatus Menunggu diproses, terbaru di atas.
3. Klik kartu: foto tampil besar di kiri, tabel peserta seri di kanan.
4. Cocokkan foto dengan urutan dan waktu, koreksi jika perlu.
5. Klik **Tandai selesai**. Kartu pindah ke tab Selesai di layar ketiga admin.

### Kasus khusus

- **Foto terunggah ke seri yang salah:** admin bisa memindahkan foto ke seri lain; tercatat di log.
- **Sinyal lemah:** foto masuk antrean unggah di HP dan terkirim ulang otomatis saat koneksi kembali.
- **Foto susulan:** seri yang sudah Selesai lalu menerima foto baru kembali ke Menunggu diproses dengan tanda “Foto tambahan”.
- **Seri belum ada foto padahal jadwal sudah lewat 5 menit:** kartu diberi warna peringatan di layar admin.

## Aturan waktu: baku, tanpa pembulatan

Waktu disimpan dan ditampilkan persis seperti yang diketik wasit, 2 angka di belakang koma: 12,98 tetap 12,98, tidak pernah menjadi 13 atau 12,9.

**Cara penyimpanan**

- Disimpan sebagai **bilangan bulat seperseratus detik** (`time_cs`): 12,98 → `1298`, 9,87 → `987`, 2:31,45 → `15145`. Bilangan bulat tidak punya galat floating point, jadi tidak ada `12.979999`.
- Teks asli ketikan juga disimpan (`time_raw`) sebagai jejak audit.
- Jangan pernah memakai `Math.round`, `toFixed(0)`, `parseFloat` untuk tampilan, atau kolom `FLOAT` di database.

**Validasi input**

| Ketikan | Hasil | Keterangan |
| --- | --- | --- |
| `12,98` | 12,98 | Format standar |
| `12.98` | 12,98 | Titik diterima, ditampilkan dengan koma |
| `9,87` | 9,87 |  |
| `2:31,45` | 2:31,45 | Untuk 800 m dan estafet (menit:detik,seperseratus) |
| `12,9` | ditolak | Wajib 2 desimal; minta wasit menulis 12,90 jika memang begitu |
| `13` | ditolak | Wajib 2 desimal (13,00) |
| `12,987` | ditolak | Lebih dari 2 desimal, tidak dipotong diam-diam |

Pola yang diterima: `^(\d{1,2}:)?\d{1,2}[.,]\d{2}$`.

**Tampilan dan peringkat**

- Format tampilan: detik di bawah 60 → `12,98`; 60 detik atau lebih → `2:31,45`.
- Peringkat dan pemilihan 8 finalis diurutkan dari `time_cs` terkecil. Waktu sama persis diberi tanda **Seri waktu** untuk diputuskan admin dari foto.
- Baris DNS, DNF, DQ tidak punya waktu dan selalu di bawah dalam peringkat.

## Desain UI

Desainnya sederhana dan cepat dibaca di lapangan: latar putih, satu warna aksen, tombol besar, teks minimal 16 px, dan status pakai warna yang konsisten di semua halaman.

**Warna status:** abu-abu = Belum ada foto, kuning = Menunggu diproses, hijau = Selesai, merah = terlambat (jadwal lewat 5 menit tanpa foto).

| Halaman | Rute | Untuk | Isi utama |
| --- | --- | --- | --- |
| Login | `/` | Semua | Kolom PIN, pilihan nama (Wasit 1/2, Admin 1/2/3), tombol Masuk |
| Pilih seri | `/wasit` | Wasit (HP) | Dropdown acara, daftar seri berupa tombol besar “Seri 3/16 · 08.48” dengan titik warna status; seri berikutnya disorot |
| Unggah seri | `/wasit/seri/[id]` | Wasit (HP) | Judul seri, 2 tombol besar (Ambil foto / Galeri), thumbnail foto terunggah, daftar lintasan dengan kolom urutan + waktu + KET., tombol Kirim lebar penuh di bawah |
| Antrian | `/admin` | Admin (laptop) | Tab Menunggu / Belum ada foto / Selesai / Semua dengan angka; kartu seri: label acara + seri, thumbnail, jam unggah, pengunggah, badge “Baru” atau “Sedang dicek Admin 2” |
| Detail seri | `/admin/seri/[id]` | Admin (laptop) | Kiri: foto besar dengan zoom dan geser; kanan: tabel lembar juri (Lint, No. dada, Nama, Klub, Urutan, Waktu, KET.) yang bisa diedit; bawah: tombol hijau **Tandai selesai** dan riwayat aksi |
| Rekap | `/admin/rekap` | Admin | Per acara: progres seri (mis. 12/16 selesai) dan ranking waktu gabungan, 8 teratas ditandai finalis |

**Prinsip tampilan HP wasit**

- Satu tangan cukup: tombol utama di sepertiga bawah layar.
- Tidak ada langkah konfirmasi berulang; Kirim cukup sekali, dengan pesan “Terkirim” hijau.
- Waktu diketik dengan keyboard angka (`inputMode="decimal"`).

**Prinsip tampilan admin**

- Tidak perlu refresh; kartu baru masuk dengan animasi singkat.
- Pintasan keyboard di detail seri: panah kiri/kanan ganti foto, `S` tandai selesai, `Esc` kembali.

## Arsitektur teknis

Satu aplikasi Next.js (App Router) menangani frontend dan backend sekaligus: halaman React untuk UI, Route Handler `/api/*` untuk backend, dan Server-Sent Events (SSE) untuk realtime ke 3 admin.

### Stack

| Bagian | Pilihan | Alasan |
| --- | --- | --- |
| Framework | Next.js 15, App Router, TypeScript | FE + BE dalam satu repo dan satu deploy |
| UI | Tailwind CSS | Cepat untuk desain sederhana |
| Database | MongoDB (Mongoose) | Sudah familiar dengan stack MERN; struktur acara-seri-baris cocok sebagai dokumen |
| Realtime | SSE dari Route Handler `GET /api/stream` + polling cadangan tiap 5 detik | Satu arah server → admin sudah cukup; lebih sederhana dari WebSocket |
| Penyimpanan foto | Folder disk server (`/uploads`) atau Cloudinary | Disk paling sederhana di VPS; Cloudinary jika deploy serverless |
| Kompres foto | `browser-image-compression` di HP sebelum unggah | Unggah cepat di sinyal stadion |
| Auth | PIN per peran, cookie sesi `httpOnly` ditandatangani (`jose`) | Tanpa akun, cukup untuk 1 hari lomba |
| Deploy | VPS/Node server (`next start`) dengan 1 instance | SSE butuh koneksi panjang; Vercel membatasi durasi fungsi |

### Skema data (MongoDB)

```
events     { _id, no: 9, name: "30 Meter TK Putra", round: "Penyisihan", type: "individu|estafet", finalFrom?: 9 }
heats      { _id, eventId, heatNo: 3, heatTotal: 16, scheduled: "08.48", status: "no_photo|pending|done",
             startTime?, judgeName?, timerName?, doneBy?, doneAt?, viewingBy?, updatedAt }
entries    { _id, heatId, lane: 2, bib: "13", name, club, teamMembers?: [{bib, name}],
             place?: 1, timeCs?: 543, timeRaw?: "5,43", remark?: "DNS|DNF|DQ", remarkNote? }
photos     { _id, heatId, url, width, height, uploadedBy, uploadedAt }
logs       { _id, heatId, actor, action: "upload|edit_time|mark_done|undo_done|move_photo", detail, at }
```

Indeks: `heats.status`, `heats.eventId + heatNo` (unik), `entries.heatId`, `entries.bib`.

### API

| Metode | Endpoint | Fungsi |
| --- | --- | --- |
| POST | `/api/auth/login` | Cek PIN, set cookie sesi dengan peran + nama |
| GET | `/api/events` | Daftar acara + ringkasan status seri |
| GET | `/api/heats?status=pending` | Daftar seri untuk antrian |
| GET | `/api/heats/[id]` | Detail seri: entries, photos, logs |
| POST | `/api/heats/[id]/photos` | Unggah foto (multipart), status jadi `pending` |
| PATCH | `/api/heats/[id]/entries` | Simpan urutan, waktu, KET. (validasi format waktu di server juga) |
| POST | `/api/heats/[id]/done` | Tandai selesai / batalkan |
| POST | `/api/heats/[id]/viewing` | Tanda “sedang dicek” (kedaluwarsa 60 detik) |
| GET | `/api/stream` | SSE: event `heat.updated`, `photo.added`, `heat.viewing` |
| GET | `/api/export.csv` | Ekspor semua hasil |

### Cara kerja realtime

1. Wasit mengunggah foto lewat `POST /api/heats/[id]/photos`.
2. Server menyimpan foto dan dokumen, lalu memancarkan event ke event bus di memori (`EventEmitter`).
3. Setiap admin memegang koneksi `GET /api/stream`; event diteruskan sebagai SSE.
4. Di browser, `EventSource` menerima event dan memperbarui cache (SWR/React Query) tanpa refresh.
5. Jika koneksi SSE putus, browser tersambung ulang otomatis dan polling 5 detik memastikan tidak ada data terlewat.

## Rencana rilis, risiko, dan pertanyaan terbuka

Karena lomba dimulai Sabtu 19 Desember pukul 06.45, MVP dibatasi ke F1-F7 dan harus sudah dites di HP wasit malam ini.

### Tahapan

| Tahap | Kapan | Isi |
| --- | --- | --- |
| MVP | Jumat 18 Des, siang-sore | F1-F7: login PIN, daftar seri dari seed, unggah foto, isi waktu, antrian realtime, tandai selesai |
| Uji coba | Jumat 18 Des, malam | Simulasi 3 laptop admin + 2 HP wasit, 20 seri dummy, uji sinyal lemah, cek waktu 12,98 tidak berubah |
| Hari lomba | Sabtu 19 Des | Dipakai penuh; 1 orang standby teknis di sekretariat |
| Lanjutan | Setelah lomba | F8-F10, isi otomatis lembar Final, halaman hasil publik, impor PDF otomatis |

### Risiko dan cadangan

| Risiko | Dampak | Cadangan |
| --- | --- | --- |
| Sinyal internet stadion buruk | Foto lambat atau gagal terkirim | Kompres di HP, antrean unggah ulang otomatis, siapkan hotspot/modem khusus panitia |
| Server mati saat lomba | Admin tidak bisa melihat foto | Wasit tetap simpan foto di galeri HP; lembar juri kertas tetap diisi sebagai sumber cadangan |
| Salah pilih seri saat unggah | Bukti tertukar | Judul seri besar di layar unggah, fitur pindah foto oleh admin |
| Data seed salah ketik dari PDF | Nama atau no. dada tidak cocok | Cek seed bersama panitia malam ini; admin bisa edit nama di detail seri |
| HP wasit habis baterai | Unggah terhenti | Powerbank di meja finish, wasit kedua bisa login dari HP lain |

### Pertanyaan terbuka

- Apakah waktu diisi oleh wasit finish di HP, atau oleh pencatat waktu/admin dari foto?
- Berapa wasit finish yang mengunggah bersamaan, dan apakah tiap wasit memegang acara tertentu?
- Hosting yang dipakai: VPS sendiri (disarankan untuk SSE) atau Vercel (perlu Cloudinary + polling)?
- Apakah 800 m perlu format menit (2:31,45) atau ditulis dalam detik saja (151,45)?
- Siapa yang menyiapkan file seed peserta dari PDF, dan kapan finalnya?
- Apakah hasil perlu ditampilkan ke publik/orang tua di hari yang sama?
