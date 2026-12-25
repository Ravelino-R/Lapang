# Lapang

Demo booking lapangan badminton. Pemesan memilih jam kosong dari HP tanpa membuat akun, pemilik mengatur jadwal, harga, dan hari libur. Dibuat dengan Astro dan Supabase. Rancangan: `docs/rancangan.md` dan `docs/rancangan-pembayaran.md`.

**[Buka demonya: ravelino-r.github.io/Lapang](https://ravelino-r.github.io/Lapang/)**

![Jadwal tiga lapangan dengan jam 20.00 sampai 22.00 di Lap 1 terpilih](docs/gambar/jadwal.jpg)

Di demo, setiap pengunjung mendapat GOR contoh sendiri. Buka tautan pemesannya di HP lain untuk melihat jam yang baru dipesan berubah menjadi "terisi" tanpa memuat ulang halaman.

<img src="docs/gambar/hp.jpg" width="300" alt="Jadwal di HP, dengan jam 19.00 sampai 21.00 di Lap 3 terpilih">

Pemilik melihat pesanan per hari, mencatat pesanan lewat telepon, membatalkan, dan menandai lunas. Nama dan nomor di gambar ini rekaan.

![Halaman pemilik dengan pesanan hari Sabtu dan rincian satu pesanan yang lunas online](docs/gambar/pemilik.jpg)

## Mencegah dobel booking

Tabel `pesanan` punya exclusion constraint `tidak_dobel` di Postgres: dua pesanan aktif tidak bisa memakai jam yang bertumpuk di lapangan dan tanggal yang sama. Kalau dua orang mengirim bersamaan, database menerima satu dan menolak yang lain dengan `JAM_TERISI`, apa pun yang tampil di layar mereka.

Setiap pesanan online juga membawa token acak. Kalau internet putus setelah tombol ditekan, pengiriman ulang memakai token yang sama, jadi pesanannya tetap satu.

Pemesan tidak punya izin membaca tabel. Jadwal umum hanya memuat jam, harga, dan terisi atau tidak.

## Pembayaran simulasi

Tidak ada uang, bank, atau payment gateway sungguhan. Memesan di GOR contoh menahan jam selama 15 menit dan menampilkan QR ke "Dompet Main-main", halaman rekaan di situs ini. Setelah "Bayar" ditekan di sana, halaman pesanan berubah menjadi lunas. Lewat 15 menit, pesanan batal dan jamnya bisa dipesan lagi.

QR-nya berisi alamat situs, bukan QRIS. Di GOR contoh pemesan tidak bisa memilih bayar di tempat, supaya tidak ada jam yang tertahan oleh orang yang tidak datang; database yang menolaknya. Pembayaran simulasi tidak berlaku di GOR tetap, karena bisa menandai lunas tanpa uang.

![Halaman menunggu pembayaran dengan QR, sisa waktu, dan tulisan "Simulasi, tanpa uang sungguhan"](docs/gambar/bayar.jpg)

## Menjalankan

Perlu Node.js 22.23.4 atau lebih baru, dan proyek Supabase sendiri (bagian berikutnya). Kalau Node dipasang lewat fnm, tambahkan `fnm exec --using=default` di depan, misalnya `fnm exec --using=default npm.cmd run dev`.

- `npm ci`: pasang kebutuhan proyek.
- `npm run dev`: jalankan di komputer sendiri.
- `npm test`: uji hitungan di browser dan aturan SQL. Database ujinya PGlite, jadi tidak perlu Docker atau Supabase.
- `npm run uji:rebutan`: uji ke proyek Supabase di `.env`. Sepuluh pemesan berebut satu jam, lalu pembayaran berebut dengan pembatalan. Memakai satu login anonim setiap kali.
- `npm run build`: hasil akhir di `dist`. Isi `URL` dengan alamat situs, dan `BASE` bila situs ada di subfolder, misalnya `/Lapang`.

## Menyiapkan Supabase

Ikuti [docs/siapkan-supabase.md](docs/siapkan-supabase.md): buat proyek, izinkan login anonim, jalankan semua berkas di `supabase/migrations/` berurutan, lalu salin `.env.example` menjadi `.env` dan isi alamat serta kunci publiknya.

Kunci publik (`sb_publishable_...`) memang ikut terbit di situs; yang membatasi akses adalah aturan di database. Kunci `sb_secret_...` atau `service_role` tidak dipakai di mana pun dan tidak boleh masuk ke repo atau variabelnya.

## Menerbitkan

Situs terbit ke GitHub Pages setiap ada perubahan di `main` (`.github/workflows/terbitkan.yml`). Sebelum pertama kali:

1. Settings > Pages: pilih GitHub Actions sebagai sumbernya.
2. Settings > Secrets and variables > Actions > Variables: isi `PUBLIC_SUPABASE_URL` dan `PUBLIC_SUPABASE_KEY`, sama dengan isi `.env`.

Kalau tes gagal, variabelnya kosong, atau kuncinya ternyata kunci rahasia, penerbitan berhenti dan versi lama tetap online. Untuk repo dengan nama lain, ganti `URL` dan `BASE` di berkas itu.

`.github/workflows/jaga.yml` memanggil database sekali sehari, karena proyek Supabase gratis dijeda setelah sekitar seminggu sepi. Kalau gagal, periksa proyeknya di dashboard Supabase. Panggilan ini tidak menjamin proyeknya tetap aktif. GitHub juga mematikan workflow terjadwal di repo publik yang 60 hari tanpa aktivitas; nyalakan lagi dari tab Actions.

## Batasan demo

- GOR contoh berlaku 24 jam, lalu dihapus bersama pesanannya. Isinya paling banyak 200 pesanan.
- Pembuat GOR contoh bisa melihat nama dan nomor yang diisi pemesan di GOR itu, jadi pakai data rekaan.
- Supabase membatasi login anonim 30 kali per jam per alamat IP. Pengunjung baru di jaringan yang ramai bisa diminta mencoba lagi nanti.
- Booking per jam penuh, 1 sampai 4 jam, untuk hari ini sampai 13 hari ke depan, menurut waktu Jakarta. Jam buka tidak melewati tengah malam.
- Tidak ada WhatsApp otomatis, pengembalian dana, atau pendaftaran pemilik baru. Pengunjung menjadi pemilik GOR contohnya lewat login anonim.
- Kalau Supabase tidak menjawab, situs menampilkan "Demo sedang istirahat".
