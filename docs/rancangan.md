# Rancangan Lapang (disetujui 2026-12-25)

**Tujuan:** demo portofolio booking lapangan yang memakai database, login, dan data bersama sungguhan. Empat proyek sebelumnya berjalan tanpa server; proyek ini menutup celah itu.

**Untuk siapa:** calon klien dan tim perekrut yang mencoba demo, sebagai pemesan dan sebagai pemilik.

**Nama:** "Lapang" masih sementara.

Butir bertanda **(usulan)** belum dibahas saat rancangan disetujui. Itu pilihan saya dan masih bisa diganti.

## Pendekatan

| Pilihan | Pertimbangan |
|---|---|
| **Astro + Supabase (dipilih)** | Database, login, dan pembaruan langsung sudah tersedia; situs tetap statis di GitHub Pages. Bergantung pada layanan luar. |
| Server dan database sendiri | Paling banyak menunjukkan backend, tetapi lebih lama dan hosting serta keamanannya harus dirawat. |
| Hanya di browser | Paling cepat, tetapi tidak ada data bersama. |

## Pemesan (HP dulu, tanpa daftar akun)

```
 GOR Contoh · Badminton      < Sab 26 Des >
          Lap 1     Lap 2     Lap 3
 18.00    terisi    80rb      80rb
 19.00    terisi    [PILIH]   terisi
 20.00    100rb     [PILIH]   100rb
 ------------------------------------------
 Lap 2 · 19.00–21.00 · Rp180.000   [ Pesan ]
```

1. Pilih tanggal, lalu ketuk jam kosong. Jam yang dipilih harus berurutan di satu lapangan.
2. Isi nama dan nomor WhatsApp.
3. Dapat kode booking dan halaman pesanan untuk melihat atau membatalkan.

Di GOR contoh, pemesan membayar saat memesan (simulasi). Jam yang baru diambil orang lain berubah menjadi "terisi" tanpa memuat ulang halaman.

## Pemilik (perlu login)

- **Jadwal:** isi pesanan lewat telepon, batalkan, tandai lunas.
- **Pengaturan:** nama dan harga lapangan, jam buka, rentang jam ramai, hari libur.
- **Ringkasan:** pendapatan minggu ini (Senin–Minggu, hanya yang lunas) dan jumlah jam terpesan per jam.

## Demo

- Setiap pengunjung mendapat GOR contoh sendiri, dihapus setelah 24 jam. Pembuat GOR contoh melihat nama dan nomor siapa pun yang memesan lewat tautannya, jadi formulirnya meminta nomor rekaan. Orang lain tidak bisa melihatnya.
- **(usulan)** Tombol "Coba demo" memakai login anonim Supabase, jadi pengunjung langsung menjadi pemilik GOR contohnya. Tautan pemesan bisa dibuka di HP lain untuk melihat pembaruan langsung.
- **(usulan)** Halaman masuk dengan email dan kata sandi tetap ada, untuk satu GOR tetap milik Ravelino. Tidak ada pendaftaran umum.

## Aturan

- Dobel booking ditolak oleh database (exclusion constraint), bukan oleh tampilan.
- Harga dihitung di database. Total pesanan lama tidak berubah saat harga diubah.
- Pemesan tidak bisa membaca tabel apa pun. Jadwal umum hanya memuat jam, harga, dan terisi atau tidak.
- **(usulan)** Booking per jam penuh, 1 sampai 4 jam, untuk hari ini sampai 13 hari ke depan. Jam yang sudah mulai tidak bisa dipesan. Zona waktu Asia/Jakarta.
- **(usulan)** Jam buka tidak melewati tengah malam.
- **(usulan)** Pemesan bisa membatalkan sampai jam mulai, kecuali pesanan sudah lunas.
- **(usulan)** Hari libur atau jam buka baru tidak menghapus pesanan yang sudah ada. Pemilik diberi tahu jumlahnya.
- **(usulan)** Paling banyak 200 pesanan per GOR contoh, supaya demo tidak dibanjiri.

## Bukan bagian versi pertama

Pembayaran dengan uang sungguhan (simulasinya ada di `rancangan-pembayaran.md`), WhatsApp otomatis, banyak GOR dalam satu akun, pendaftaran umum, dua bahasa.

## Batas layanan (dicek 2026-12-25)

- Paket gratis Supabase: 2 proyek aktif, 50.000 pengguna per bulan, database 500 MB, 200 koneksi langsung bersamaan. Proyek dijeda setelah sekitar seminggu sepi. Sumber: [harga](https://supabase.com/pricing), [tagihan](https://supabase.com/docs/guides/platform/billing-on-supabase).
- Login anonim dibatasi 30 per jam per alamat IP, dan pengguna anonim tidak dihapus otomatis. Sumber: [login anonim](https://supabase.com/docs/guides/auth/auth-anonymous).
- **(usulan)** Panggilan ringan setiap hari menjaga proyek tetap aktif, tetapi itu bukan jaminan. Kalau layanan tidak menjawab, situs menampilkan "Demo sedang istirahat" beserta gambar tampilannya.

## Selesai kalau

- Dua perangkat yang berebut jam yang sama hanya menghasilkan satu booking.
- Demo pemesan dan pemilik bisa dicoba online.
- Lapangan mini dengan lampu sorot berdiri di pulau portofolio.

## Tampilan (disetujui 2026-12-25)

- Tiap kolom jadwal adalah karpet lapangan badminton dilihat dari atas, dengan garis putih ganda di tepinya.
- Hijau `#0b7a55` untuk jam biasa, biru `#1d5fb4` untuk jam ramai, versi gelapnya untuk "terisi", putih untuk pilihan. Lantai `#e6ece9`, papan ringkasan dan teks `#0b2a21`.
- Huruf Sofia Sans. Kok jatuh ke petak yang dipilih; itu satu-satunya animasi utama.
- HP: ringkasan menempel di bawah layar. Komputer: tanggal dan ringkasan di kiri, jadwal di kanan.
