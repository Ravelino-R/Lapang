# Rencana Kerja Lapang

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Demo booking lapangan online dengan sisi pemesan dan pemilik, tanpa kemungkinan dobel booking.

**Architecture:** Situs Astro statis di GitHub Pages memanggil fungsi SQL di Supabase. Semua aturan ada di database; browser hanya menampilkan. Perubahan disiarkan sebagai "tanggal X berubah" tanpa data pribadi, lalu halaman mengambil ulang jadwalnya.

**Tech Stack:** Astro 7, TypeScript, `@supabase/supabase-js` 2, Postgres (Supabase), `node --test`, `@electric-sql/pglite` untuk menguji SQL tanpa Docker.

**Spec:** `docs/rancangan.md`

## Global Constraints

- Node `>=22.23.4`. Di komputer ini: awali perintah dengan `fnm exec --using=default`, dan pakai `npm.cmd`.
- Teks antarmuka bahasa Indonesia. Nama fungsi, tabel, dan file juga Indonesia, seperti TopUpShop.
- Booking per jam penuh, 1–4 jam, hari ini sampai +13 hari, zona `Asia/Jakarta`, jam buka tidak melewati 24.
- GOR contoh kedaluwarsa setelah 24 jam; paling banyak 200 pesanan per GOR contoh.
- Browser hanya memegang URL proyek dan kunci publik (publishable/anon). Kunci `service_role` tidak pernah masuk repo atau situs.
- Setiap tabel memakai RLS. Setiap fungsi `security definer` memakai `set search_path = ''`, dan `execute` dicabut dari `public` sebelum diberikan ke peran yang perlu.
- Animasi mati untuk `prefers-reduced-motion`; semua kontrol bisa dipakai lewat papan ketik.
- Membuat akun, memasukkan kunci, membuat repo GitHub, dan menerbitkan dilakukan atau disetujui oleh Ravelino.

## Review Focus

1. Internet putus setelah menekan "Pesan", lalu ditekan lagi: hanya satu booking, dan kodenya tetap tampil (Tugas 2 dan 4).
2. Halaman dibiarkan terbuka sampai jamnya lewat atau GOR kedaluwarsa: pesan jelas, bukan layar kosong (Tugas 2 dan 4).
3. Browser di zona waktu lain: "hari ini" tetap hari di Jakarta (Tugas 1).
4. Nama berisi HTML seperti `<img onerror>`: tampil sebagai teks (Tugas 5).
5. Nomor WhatsApp ditulis `+62 812-…`, `62812…`, atau `0812 …`: semua diterima dan disimpan seragam (Tugas 1 dan 2).

## Susunan file

| File | Tanggung jawab |
|---|---|
| `supabase/migrations/0001_tabel.sql` | Tabel, constraint, RLS |
| `supabase/migrations/0002_fungsi.sql` | Semua fungsi dan izinnya |
| `supabase/migrations/0003_hapus_terjadwal.sql` | Jadwal `pg_cron` (hanya di Supabase) |
| `src/lib/waktu.mjs`, `src/lib/pilihan.mjs`, `src/lib/teks.mjs` | Tanggal, pemilihan jam, format dan pesan galat |
| `src/lib/api.ts` | Satu-satunya file yang memanggil Supabase |
| `src/scripts/*.ts` | Perilaku tiap halaman |
| `src/pages/` | `index`, `gor`, `pesanan`, `pemilik`, `masuk`, `404` |
| `test/bantu-db.mjs` | PGlite dengan tiruan `auth` dan `realtime` |
| `uji/rebutan.mjs` | Uji rebutan ke Supabase sungguhan |

---

### Task 1: Kerangka dan hitungan di browser

**Files:** Create `package.json`, `astro.config.mjs`, `tsconfig.json`, `.gitignore`, `src/lib/{waktu,pilihan,teks}.mjs`; Test `test/{waktu,pilihan,teks}.test.mjs`

**Interfaces — Produces:**
- `waktu.mjs`: `hariIni(sekarang = new Date()): string` (`YYYY-MM-DD` di Jakarta), `tambahHari(tanggal, n): string`, `senin(tanggal): string`, `labelTanggal(tanggal): string`
- `pilihan.mjs`: `ketuk(pilihan, lapanganId, jam, kosong): Pilihan | null`; `Pilihan = { lapanganId, mulai, selesai }`; `kosong(jam): boolean`
- `teks.mjs`: `rupiah(n): string`, `jam(n): string`, `rapikanWa(teks): string | null`, `pesanGalat(kode): string`

- [ ] **Step 1:** `git init`, lalu salin `astro.config.mjs`, `tsconfig.json`, dan `.gitignore` dari TopUpShop. Skrip `package.json` sama (`dev`, `build`, `preview`, `test`). Tambahkan `.env` ke `.gitignore`. Pasang `astro`, `@supabase/supabase-js`, dan `@electric-sql/pglite` (dev).
- [ ] **Step 2:** Tulis tes:

```js
assert.equal(hariIni(new Date('2026-12-25T18:00:00Z')), '2026-12-26') // 01.00 di Jakarta
assert.equal(tambahHari('2026-12-31', 1), '2027-01-01')
assert.equal(senin('2026-12-27'), '2026-12-21') // Minggu ikut minggu sebelumnya
assert.equal(labelTanggal('2026-12-26'), 'Sab 26 Des')

const semua = () => true
const satu = { lapanganId: 'a', mulai: 19, selesai: 20 }
assert.deepEqual(ketuk(null, 'a', 19, semua), satu)
assert.deepEqual(ketuk(satu, 'a', 20, semua), { ...satu, selesai: 21 })
assert.deepEqual(ketuk(satu, 'a', 18, semua), { ...satu, mulai: 18 })
assert.equal(ketuk(satu, 'a', 19, semua), null)                          // ketuk lagi = batal
assert.deepEqual(ketuk(satu, 'b', 10, semua), { lapanganId: 'b', mulai: 10, selesai: 11 })
assert.deepEqual(ketuk(satu, 'a', 22, semua), { lapanganId: 'a', mulai: 22, selesai: 23 }) // tidak bersambung = mulai baru
assert.deepEqual(ketuk({ lapanganId: 'a', mulai: 15, selesai: 19 }, 'a', 19, semua), satu) // lebih dari 4 jam = mulai baru
assert.equal(ketuk(null, 'a', 19, () => false), null)

for (const t of ['0812 3456 7890', '+62 812-3456-7890', '6281234567890']) assert.equal(rapikanWa(t), '6281234567890')
for (const t of ['', '12345', '0212345678', 'abc']) assert.equal(rapikanWa(t), null)
assert.equal(rupiah(180000), 'Rp180.000')
assert.equal(jam(9), '09.00')
assert.match(pesanGalat('TIDAK_DIKENAL'), /coba lagi/i)
```

  Tambahan untuk `ketuk`: mengetuk ujung pilihan yang lebih dari satu jam memendekkannya; mengetuk bagian tengah memulai pilihan baru di jam itu.
- [ ] **Step 3:** Jalankan `npm test`. Expected: gagal karena modul belum ada.
- [ ] **Step 4:** Tulis ketiga modul. Pakai `Intl` dengan `timeZone: 'Asia/Jakarta'`. `rapikanWa` menerima nomor yang setelah dirapikan cocok dengan `^628\d{7,11}$`. `pesanGalat` memuat semua kode dari Tugas 2.
- [ ] **Step 5:** `npm test`. Expected: lulus. Commit `Kerangka proyek dan hitungan jam`.

---

### Task 2: Database

**Files:** Create `supabase/migrations/0001_tabel.sql`, `0002_fungsi.sql`, `0003_hapus_terjadwal.sql`, `test/bantu-db.mjs`; Test `test/db.test.mjs`

**Tabel:**
- `gor`: `id uuid`, `kode text unique` (10 huruf acak), `pemilik uuid unique → auth.users on delete cascade`, `nama`, `jam_buka`, `jam_tutup` (`0 ≤ buka < tutup ≤ 24`), `ramai_mulai`, `ramai_selesai`, `kedaluwarsa timestamptz null` (null = tetap)
- `lapangan`: `id`, `gor_id`, `nama`, `urutan`, `harga_biasa`, `harga_ramai` (keduanya `int ≥ 0`), `aktif`
- `libur`: `gor_id`, `tanggal`, kunci utama keduanya
- `pesanan`: `id`, `token uuid unique`, `kode text`, `gor_id`, `lapangan_id`, `tanggal`, `jam_mulai`, `jam_selesai`, `nama`, `wa`, `total`, `asal` (`online`/`telepon`), `status` (`aktif`/`batal`), `lunas bool`, `dibuat`

Semua relasi anak memakai `on delete cascade`. Inti anti dobel booking, sudah dicoba di PGlite:

```sql
create extension if not exists btree_gist with schema extensions;
constraint tidak_dobel exclude using gist
  (lapangan_id with =, tanggal with =, int4range(jam_mulai, jam_selesai) with &&)
  where (status = 'aktif')
```

**Interfaces — Produces (fungsi `public`):**

| Fungsi | Peran | Hasil |
|---|---|---|
| `jadwal(p_kode text, p_tanggal date)` | anon, authenticated | json: `{ nama, tanggal, libur, jam_buka, jam_tutup, lapangan: [{ id, nama, jam: [{ jam, harga, keadaan }] }] }`; `keadaan` = `kosong`/`terisi`/`lewat` |
| `pesan(p_kode, p_token uuid, p_lapangan uuid, p_tanggal date, p_mulai int, p_selesai int, p_nama text, p_wa text)` | anon, authenticated | json pesanan (bentuk `lihat_pesanan`) |
| `lihat_pesanan(p_token uuid)` | anon, authenticated | json: `{ kode, gor, gor_kode, lapangan, tanggal, mulai, selesai, nama, total, status, lunas, bisa_batal }` |
| `batalkan_pesanan(p_token uuid)` | anon, authenticated | json pesanan |
| `buat_demo()` | authenticated | text: kode GOR; panggilan kedua mengembalikan GOR yang sama selama belum kedaluwarsa |
| `pesan_telepon(p_lapangan, p_tanggal, p_mulai, p_selesai, p_nama, p_wa)` | authenticated | json pesanan; `p_wa` boleh kosong |
| `ubah_pesanan(p_id uuid, p_aksi text)` | authenticated | void; aksi `batal`, `lunas`, `belum_lunas` |
| `ringkasan(p_senin date)` | authenticated | json: `{ pendapatan, jumlah, per_jam: [{ jam, terpesan }] }` |
| `hapus_demo()` | tidak ada (hanya cron) | jumlah pengguna terhapus |

`p_token` dibuat browser sebelum mengirim. Token yang sama dari GOR yang sama mengembalikan pesanan yang sudah ada, sehingga percobaan ulang aman.

**Kode galat** (`raise exception` dengan teks ini): `GOR_TIDAK_ADA`, `JAM_TERISI`, `JAM_LEWAT`, `JAM_TIDAK_SAH`, `TANGGAL_TIDAK_SAH`, `LIBUR`, `NAMA_TIDAK_SAH` (setelah dirapikan 2–60 huruf), `WA_TIDAK_SAH`, `PENUH`, `PESANAN_TIDAK_ADA`, `TIDAK_BISA_BATAL`, `BUKAN_PEMILIK`.

**RLS dan izin:** cabut semua hak tabel dari `anon` dan `authenticated`. Lalu untuk `authenticated`, hanya pada baris miliknya: `select` di keempat tabel; `update` di `gor` (`nama`, `jam_buka`, `jam_tutup`, `ramai_mulai`, `ramai_selesai`) dan `lapangan` (`nama`, `harga_biasa`, `harga_ramai`, `aktif`); `insert` dan `delete` di `libur`.

**Siaran:** trigger pada `pesanan`, `libur`, `lapangan`, dan `gor` memanggil `realtime.send(payload, 'berubah', 'gor:' || kode, false)`. Payload hanya `{ "tanggal": "…" }`, atau `{}` bila semua tanggal terpengaruh.

**Isi `buat_demo`:** "GOR Contoh", buka 8–23, ramai 20–23, tiga lapangan 80.000/100.000, dan 12 pesanan contoh tersebar Senin–Minggu minggu berjalan. Sebagian lunas, bernama rekaan, dengan nomor `6280000000xx` yang ditulis langsung ke tabel.

- [ ] **Step 1:** Tulis `test/bantu-db.mjs`: `buatDb(): Promise<Db>` membuat PGlite dengan `btree_gist`, skema `extensions`/`auth`/`realtime`, peran `anon` dan `authenticated`, tiruan `auth.uid()` (membaca `request.jwt.claim.sub`) dan `realtime.send` (mencatat ke tabel `realtime.terkirim`), lalu menjalankan migrasi 0001 dan 0002. `Db` punya `sebagai(peran, uid?)`, `rpc(nama, args)`, `sql(teks, args)`, dan `penggunaBaru()`.
- [ ] **Step 2:** Tulis tes berikut, masing-masing satu `test()`; tanggal selalu besok kecuali disebut lain:
  - 19–21 berhasil dengan total 180000; 20–22 di lapangan sama `JAM_TERISI`; 21–22 berhasil; 20–22 di lapangan lain berhasil
  - setelah dibatalkan, jam yang sama bisa dipesan lagi
  - token sama dikirim dua kali: kode sama, tetap satu baris
  - kemarin dan hari ke-14 `TANGGAL_TIDAK_SAH`; hari ke-13 berhasil
  - 5 jam, 0 jam, dan jam di luar jam buka `JAM_TIDAK_SAH`
  - lapangan milik GOR lain `JAM_TIDAK_SAH`
  - jam yang sudah mulai hari ini `JAM_LEWAT`, dan `jadwal` menandainya `lewat`. Uji lewat fungsi internal `sudah_lewat(tanggal, jam, sekarang timestamptz)` supaya hasilnya tidak bergantung pada jam tes dijalankan
  - hari libur `LIBUR`; pesanan yang sudah ada tetap `aktif`
  - nama `' '` `NAMA_TIDAK_SAH`; nomor `123` `WA_TIDAK_SAH`; nomor `+62 812-3456-7890` tersimpan `6281234567890`
  - GOR kedaluwarsa: `jadwal` dan `pesan` memberi `GOR_TIDAK_ADA`; pesanan ke-201 `PENUH`
  - `anon` ditolak membaca keempat tabel; `jadwal` tidak memuat nama atau nomor pemesan
  - pemilik A melihat 0 baris milik B; `ubah_pesanan` dan `pesan_telepon` ke milik B `BUKAN_PEMILIK`; pemilik tidak bisa mengubah `kedaluwarsa`
  - pesanan lunas tidak bisa dibatalkan pemesan, tetapi bisa oleh pemilik
  - harga dinaikkan: total lama tetap
  - `ringkasan` menghitung hanya yang lunas dan aktif untuk pendapatan
  - `buat_demo` dua kali: kode sama; siaran tidak memuat nama atau nomor
  - `hapus_demo` menghapus pengguna anonim berumur 25 jam beserta GOR-nya, dan membiarkan yang berumur 23 jam serta akun email
- [ ] **Step 3:** `node --test test/db.test.mjs`. Expected: gagal karena migrasi belum ada.
- [ ] **Step 4:** Tulis migrasi 0001 dan 0002 sampai semua tes lulus.
- [ ] **Step 5:** Tulis 0003: aktifkan `pg_cron` dan jadwalkan `select public.hapus_demo()` setiap jam. File ini tidak dijalankan PGlite; dicek di Tugas 3.
- [ ] **Step 6:** `npm test` lulus. Commit `Database: jadwal, pesanan, dan aturan akses`.

---

### Task 3: Sambungan ke Supabase

**Files:** Create `src/lib/api.ts`, `uji/rebutan.mjs`, `.env.example`

**Interfaces — Consumes:** fungsi Tugas 2. **Produces (`api.ts`):** pembungkus `jadwal`, `pesan`, `lihatPesanan`, `batalkanPesanan`, `buatDemo`, `pesanTelepon`, `ubahPesanan`, `ringkasan`, serta `masuk(email, sandi)`, `masukDemo()`, `keluar()`, `gorSaya()`, `simpanGor(isi)`, `simpanLapangan(id, isi)`, `aturLibur(tanggal, libur)`, `pesananHari(tanggal)`, `pantau(kode, saatBerubah): () => void`. Semua melempar `GalatLapang` dengan `kode`; gangguan jaringan atau proyek dijeda menjadi `LAYANAN_MATI`.

- [ ] **Step 1 (Ravelino):** Buat akun dan proyek Supabase gratis, region Asia-Pasifik. Aktifkan "Allow anonymous sign-ins". Jalankan ketiga migrasi berurutan di SQL Editor. Isi `.env` sesuai `.env.example`: `PUBLIC_SUPABASE_URL`, `PUBLIC_SUPABASE_KEY`.
- [ ] **Step 2:** Cocokkan urutan argumen `realtime.send` di proyek sungguhan lewat SQL Editor: `select pg_get_function_arguments(oid) from pg_proc where proname = 'send'`. Contoh di dokumentasi Supabase tidak seragam. Bila berbeda, perbaiki migrasi dan tiruannya bersama-sama.
- [ ] **Step 3:** Tulis `api.ts`. `pantau` berlangganan channel publik `gor:<kode>` dan memanggil `saatBerubah` juga setelah tersambung ulang.
- [ ] **Step 4:** Tulis `uji/rebutan.mjs`: buat satu demo, lalu 10 klien memesan jam yang sama lewat `Promise.allSettled`. Pastikan tepat 1 berhasil, 9 `JAM_TERISI`, dan satu pelanggan `pantau` menerima siaran dalam 5 detik. Keluar dengan kode 1 bila tidak.
- [ ] **Step 5:** `node --env-file=.env uji/rebutan.mjs`. Expected: `1 berhasil, 9 ditolak, siaran diterima`.
- [ ] **Step 6:** Pastikan `select jobname, schedule from cron.job` memuat penghapus demo. Commit `Sambungan Supabase dan uji rebutan`.

---

### Task 4: Sisi pemesan

**Files:** Create `src/layouts/Layout.astro`, `src/styles/site.css`, `src/pages/{index,gor,pesanan,404}.astro`, `src/scripts/{beranda,gor,pesanan}.ts`

**Interfaces — Consumes:** Tugas 1 dan `api.ts`. **Produces:** alamat `/gor/#<kode>` dan `/pesanan/#<token>`. Kode dan token ada di belakang `#` supaya tidak tercatat di server.

- [ ] **Step 1:** Tentukan arah visual dengan skill `impeccable` sebelum menulis CSS. Beri tampilan sendiri yang berbeda dari empat proyek lama, dan tunjukkan satu layar jadwal ke Ravelino untuk disetujui.
- [ ] **Step 2:** Beranda: satu kalimat penjelasan, tombol "Coba sebagai pemesan" dan "Coba sebagai pemilik". Keduanya memanggil `masukDemo()` (memakai sesi yang ada) lalu `buatDemo()`.
- [ ] **Step 3:** Halaman jadwal sesuai sketsa di spec: pemilih 14 tanggal, tabel jam × lapangan dengan sel `<button>`, bilah bawah berisi pilihan dan total, lalu formulir nama dan WhatsApp. Token dibuat dengan `crypto.randomUUID()` saat formulir dibuka dan dipakai ulang pada percobaan ulang.
- [ ] **Step 4:** Bila jam pilihan diambil orang lain, pilihan dilepas dan pesannya diumumkan lewat `aria-live`. Isian nama dan nomor tidak hilang.
- [ ] **Step 5:** Halaman pesanan: kode, rincian, "Salin tautan", dan "Batalkan" dengan konfirmasi.
- [ ] **Step 6:** Tampilan khusus untuk `GOR_TIDAK_ADA` ("Demo ini sudah berakhir" + tombol buat baru) dan `LAYANAN_MATI` ("Demo sedang istirahat" + gambar tampilan).
- [ ] **Step 7:** Cek di browser pada lebar 375 dan 1280: pesan dari dua tab berebut jam yang sama; matikan jaringan setelah "Pesan" lalu coba lagi (hanya satu pesanan); jalankan seluruh alur dengan papan ketik; tidak ada galat konsol. `npm run build` berhasil. Commit `Halaman pemesan`.

---

### Task 5: Sisi pemilik

**Files:** Create `src/pages/{pemilik,masuk}.astro`, `src/scripts/{pemilik,masuk}.ts`

**Interfaces — Consumes:** `api.ts`, `waktu.mjs`, `teks.mjs`.

- [ ] **Step 1:** `/masuk/` berisi email dan kata sandi, satu pesan galat umum untuk isian salah, dan tombol "Coba demo". `/pemilik/` tanpa sesi mengarah ke `/masuk/`.
- [ ] **Step 2:** Tab Jadwal: tabel hari terpilih dengan nama pemesan; ketuk pesanan untuk lunas, belum lunas, atau batal; ketuk jam kosong untuk pesanan telepon. Semua data pengguna ditulis dengan `textContent`, bukan `innerHTML`.
- [ ] **Step 3:** Tab Pengaturan: jam buka, jam ramai, nama dan harga lapangan, hari libur. Bila ada pesanan aktif di hari yang diliburkan atau di luar jam baru, tampilkan "N pesanan tetap berlaku" sebelum menyimpan.
- [ ] **Step 4:** Tab Ringkasan: pendapatan, jumlah pesanan, dan batang jam ramai minggu ini. Baca skill `dataviz` sebelum membuat batangnya.
- [ ] **Step 5:** Tampilkan tautan pemesan dengan tombol salin, sisa waktu demo, dan tombol keluar.
- [ ] **Step 6:** Cek di browser: pesanan dari tab pemesan muncul tanpa memuat ulang; nama `<img src=x onerror=alert(1)>` tampil sebagai teks; harga baru muncul di tab pemesan; lebar 375 dan 1280. `npm test` dan `npm run build` lulus. Commit `Halaman pemilik`.

---

### Task 6: Database pembayaran simulasi

**Spec:** `docs/rancangan-pembayaran.md`

**Files:** Create `supabase/migrations/0004_bayar.sql`, `test/bayar.test.mjs`; Modify `src/lib/api.ts`, `src/lib/teks.mjs`, `src/lib/galat.mjs` bila perlu, `docs/siapkan-supabase.md`, `test/bantu-db.mjs`

**Interfaces — Produces:**
- Kolom `pesanan`: `metode text` ('tempat' | 'online', bawaan 'tempat'), `kode_bayar uuid unique` (null untuk 'tempat'), `batas_bayar timestamptz` (null untuk 'tempat').
- `pesan(..., p_metode text default 'tempat')`: tepat satu versi fungsi yang tersisa; 'online' di GOR tetap → `BAYAR_ONLINE_TIDAK_ADA`; batas = now() + 15 menit.
- `lihat_bayar(p_kode uuid)` → `{gor, lapangan, tanggal, mulai, selesai, total, keadaan: 'menunggu'|'lunas'|'habis'|'batal', sisa_detik}` tanpa nama, WA, token, atau kode booking; tidak dikenal → `BAYAR_TIDAK_ADA`.
- `bayar_simulasi(p_kode uuid)` → bentuk yang sama; idempoten; `BAYAR_HABIS` setelah batas, `BAYAR_BATAL` bila pesanannya dibatalkan.
- `lihat_pesanan` dan `pesan` tambah `metode, kode_bayar, sisa_detik` (sisa waktu dari server, tidak memakai jam perangkat); `jadwal` tambah `bayar_online: boolean`.
- `api.ts`: `lihatBayar(kode)`, `bayarSimulasi(kode)`, `IsiPesanan` online menerima `metode`, tipe yang sesuai; `pesananHari` ikut mengambil `metode`.

- [ ] **Step 1:** Tes gagal dulu, untuk setiap aturan di spec dan antarmuka di atas.
- [ ] **Step 2:** Pesanan yang lewat batas bayar dilepas: tidak menghalangi pesanan baru, tampil kosong di `jadwal`, tidak terhitung di `ringkasan`, dan tidak tampil aktif bagi pemilik.
- [ ] **Step 3:** `ubah_pesanan` menolak 'belum_lunas' untuk pesanan yang lunas online (`AKSI_TIDAK_SAH`); `bisa_batal` tetap berlaku.
- [ ] **Step 4:** Izin: `lihat_bayar` dan `bayar_simulasi` untuk anon dan authenticated; fungsi bantu tertutup; `pesanan` tetap hanya terbaca pemiliknya.
- [ ] **Step 5:** 0004 dipasang di atas 0001–0003 yang sudah berisi data; aman bila gagal di tengah (satu transaksi). Panduan Supabase ditambah langkah 0004. Commit `Pembayaran simulasi: database`.

### Task 7: Halaman pembayaran simulasi

**Files:** Create `src/pages/bayar.astro`, `src/scripts/bayar.ts`; Modify halaman pemesan, pemilik, dan beranda

- [ ] **Step 1:** Pilihan "Cara bayar" di formulir; hanya bila `bayar_online`.
- [ ] **Step 2:** Halaman pesanan: menunggu pembayaran, sisa waktu, QR, transfer Bank Main-main, lunas langsung, waktu habis.
- [ ] **Step 3:** `/bayar/#<kode_bayar>` sebagai Dompet Main-main, dengan semua keadaan dan tulisan "Simulasi, tanpa uang sungguhan".
- [ ] **Step 4:** Sisi pemilik: label status dan peringatan batal. Kalimat baru di beranda.
- [ ] **Step 5:** Cek di browser pada 375 dan 1280 dengan Supabase sungguhan: dua tab, QR terbaca pemindai, balasan hilang lalu ulang, waktu habis, GOR tetap. Commit `Halaman pembayaran`.

### Task 8: Terbit dan masuk portofolio

**Files:** Create `README.md`, `docs/gambar/`, `.github/workflows/{terbitkan,jaga}.yml`; Modify `WebPortofolio/src/bangunan.js`, `WebPortofolio/src/data.js`; Create `WebPortofolio/public/proyek/lapang/*.jpg`

- [ ] **Step 1:** README berisi tangkapan layar, cara menjalankan, penyiapan Supabase, dan batasan demo. Salin `terbitkan.yml` dari WebPortofolio; langkah build memakai `BASE=/Lapang`, `URL`, dan dua variabel `PUBLIC_*` dari variabel repo.
- [ ] **Step 2:** `jaga.yml` memanggil RPC `jadwal` sekali sehari. Balasan `GOR_TIDAK_ADA` dianggap sehat. Catat di README bahwa GitHub bisa mematikan jadwal pada repo yang lama tidak aktif.
- [ ] **Step 3 (minta izin dulu):** Buat repo publik `Ravelino-R/Lapang`, unggah, dan aktifkan Pages. Periksa bahwa `.env` tidak ikut terunggah.
- [ ] **Step 4:** Ulangi uji rebutan dari situs online dengan dua perangkat sungguhan, salah satunya HP Ravelino.
- [ ] **Step 5:** Tambahkan entri `lapang` di `data.js` dengan `bangunan: 'lapangan'` dan tautan "Coba situsnya" serta "Lihat kode". Jalankan `npm test` di WebPortofolio. Expected: gagal, bangunan "lapangan" tidak dikenal.
- [ ] **Step 6:** Buat `lapangan()` di `bangunan.js` dan daftarkan di `pembuat`: lantai lapangan bergaris, net, empat tiang lampu sorot memakai bahan `lampu`, dan kok yang melambung bolak-balik lewat `hidupkan`. Tes yang ada memeriksa animasinya.
- [ ] **Step 7:** `npm test` dan `npm run build` di WebPortofolio lulus. Tunjukkan versi lokalnya, lalu unggah setelah Ravelino setuju.
