# Rancangan pembayaran online (menunggu persetujuan)

**Tujuan:** pemesan bisa membayar lewat QRIS atau transfer bank, dan pesanannya menjadi lunas otomatis. Semua memakai mode uji (Sandbox) Midtrans, tanpa uang sungguhan.

**Sudah diputuskan Ravelino:** QRIS dan transfer bank, lewat payment gateway, mode uji. Butir lain di bawah adalah usulan.

## Pendekatan

| Pilihan | Pertimbangan |
|---|---|
| **Midtrans, halaman bayar milik Midtrans/Snap (usulan)** | Midtrans yang menampilkan QR dan nomor virtual account. Kode paling sedikit, dan data pembayaran tidak lewat situs ini. Tampilannya bukan gaya Lapang. |
| Midtrans, QR digambar di halaman Lapang (Core API) | Tampilan menyatu, tetapi tiap cara bayar harus dibuat dan dirawat sendiri. |
| Cek manual oleh pemilik | Paling sederhana, tetapi tidak lunas otomatis. Tidak dipilih. |

Transfer bank di sini memakai nomor virtual account: nomor sekali pakai untuk tiap pesanan, bukan nomor rekening pribadi pemilik. Itu yang membuat pembayaran bisa dikenali otomatis.

## Alur pemesan

```
 Lap 2, 19.00–21.00            Rp180.000
 Nama            [______________]
 Nomor WhatsApp  [______________]
 Cara bayar      (o) Bayar sekarang: QRIS atau transfer
                 ( ) Bayar di tempat
 [ Lanjut bayar ]
```

1. "Lanjut bayar" mencatat pesanan, lalu membuka halaman Midtrans. "Bayar di tempat" berjalan seperti sekarang.
2. Jamnya ditahan 15 menit. Halaman pesanan menampilkan "Menunggu pembayaran, sisa 14 menit" dan tombol "Bayar".
3. Setelah dibayar, halaman pesanan berubah menjadi "Lunas" tanpa dimuat ulang.
4. Lewat 15 menit tanpa pembayaran, pesanan batal dan jamnya kosong lagi.

## Sisi pemilik

- Jadwal menampilkan "Menunggu bayar", "Lunas online", atau "Bayar di tempat".
- Lunas online tidak bisa diubah menjadi belum lunas dengan tangan.
- Membatalkan pesanan yang sudah lunas online memunculkan peringatan bahwa uangnya harus dikembalikan sendiri.

## Cara kerja

- **Dua fungsi server kecil di Supabase (Edge Functions).** `bayar` membuat transaksi dan mengecek statusnya. `kabar-bayar` menerima pemberitahuan dari Midtrans.
- **Yang menentukan lunas hanya server.** Setiap pemberitahuan diperiksa tanda tangannya, lalu statusnya ditanyakan lagi langsung ke Midtrans. Nominal harus sama dengan total di database. Pemberitahuan yang datang dua kali tidak mengubah apa pun.
- **Pemberitahuan hilang:** halaman pesanan yang sedang menunggu juga meminta server mengecek ke Midtrans.
- **Tombol "Bayar" ditekan dua kali:** tetap satu transaksi untuk satu pesanan.
- **Pembayaran terlambat:** kalau uang masuk setelah jamnya dilepas dan jam itu masih kosong, pesanan hidup lagi sebagai lunas. Kalau sudah diambil orang lain, pesanan ditandai "Perlu dikembalikan" untuk pemilik.
- **Pesanan dibatalkan saat menunggu bayar:** transaksinya ikut dibatalkan di Midtrans.
- **Data yang dikirim ke Midtrans:** nomor transaksi acak, nominal, serta nama lapangan dan jam. Nama, nomor WhatsApp, dan token pesanan tidak dikirim.
- **Database:** satu berkas baru `0004_bayar.sql`. Pesanan yang sudah ada dianggap "Bayar di tempat".

## Pengaman mode uji

- Alamat Sandbox ditulis tetap di kode. Beralih ke uang sungguhan perlu perubahan kode, bukan sekadar mengganti kunci.
- Sebelum halaman Midtrans dibuka, tampil "Mode uji: jangan bayar dengan uang sungguhan". Peringatan ini penting karena dokumentasi Midtrans menyebut QRIS uji bisa mengarah ke merchant sungguhan bila dipindai aplikasi asli.
- Aplikasi bank dan e-wallet asli tidak dipakai. Halaman pesanan memberi petunjuk singkat dan tautan ke simulator Midtrans untuk menyelesaikan pembayaran.
- Server Key disimpan di Supabase oleh Ravelino. Tidak pernah masuk repo, situs, atau chat.

## Beranda

Tambah satu kalimat: "Ini demo. Coba dari dua sisi: sebagai pemesan atau pemilik lapangan."

## Bukan bagian versi ini

Uang sungguhan, pengembalian dana otomatis (virtual account memang tidak bisa dikembalikan lewat Midtrans), uang muka, kartu kredit, dan rekening berbeda untuk tiap GOR.

## Yang dikerjakan Ravelino

1. Membuat akun Midtrans. Mode uji langsung tersedia tanpa dokumen usaha.
2. Menyimpan Server Key Sandbox di Supabase, menu Edge Functions → Secrets.
3. Menjalankan `0004_bayar.sql` di SQL Editor.
4. Memasang dua fungsi lewat dashboard Supabase.

Panduan langkahnya ditulis saat pengerjaan.

## Harus dicek saat pengerjaan

- QRIS aktif di Snap mode uji untuk akun baru; dokumentasi tidak memastikannya.
- Cara membuka fungsi `kabar-bayar` untuk Midtrans (tanpa login) dari dashboard Supabase.
- Kunci mana yang dipakai untuk tanda tangan pemberitahuan; dokumentasi terbaru menyebut kunci terpisah dari Server Key.
- Kembali dari halaman Midtrans ke pesanan yang benar.

## Selesai kalau

- Pembayaran uji lewat QRIS dan satu virtual account membuat pesanan lunas tanpa ditandai pemilik.
- Pemberitahuan palsu atau dengan nominal berbeda ditolak.
- Pesanan yang tidak dibayar melepas jamnya setelah 15 menit.
- Pembayaran terlambat dan pemberitahuan ganda tidak menghasilkan dobel booking.
- "Bayar di tempat" tetap berjalan, juga saat Midtrans tidak bisa dihubungi.

## Sumber (dicek 2026-12-25)

[Snap](https://docs.midtrans.com/reference/backend-integration.md), [pemberitahuan](https://docs.midtrans.com/reference/handle-notifications.md), [pengujian Sandbox](https://docs.midtrans.com/docs/testing-payment-on-sandbox.md), [pengembalian dana](https://docs.midtrans.com/reference/refund-transaction.md), [batas Edge Functions](https://supabase.com/docs/guides/functions/limits), [harga Supabase](https://supabase.com/pricing). Paket gratis Supabase mencakup 500.000 panggilan fungsi per bulan.
