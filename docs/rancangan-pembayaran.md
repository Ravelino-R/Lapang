# Rancangan pembayaran (disetujui 2026-12-25)

**Tujuan:** pemesan bisa mencoba membayar lewat QR atau transfer bank, dan pesanannya menjadi lunas otomatis. Semuanya simulasi buatan sendiri. Tidak ada uang, bank, atau penyedia pembayaran sungguhan.

**Keputusan Ravelino:** ada pilihan QR dan transfer bank, lunas otomatis, dan QR-nya versi main-main buatan sendiri. Butir bertanda **(usulan)** adalah pilihan saya.

## Pendekatan

| Pilihan | Pertimbangan |
|---|---|
| **Simulasi buatan sendiri (dipilih)** | Tanpa akun, kunci, atau server tambahan. Tidak mungkin ada yang membayar dengan uang sungguhan. Tidak menunjukkan integrasi payment gateway asli. |
| Midtrans mode uji | Integrasi asli, tetapi pengunjung harus memakai simulator Midtrans dan perlu akun. |
| Cek manual oleh pemilik | Tidak lunas otomatis. |

## Alur pemesan

1. Pesanan di GOR contoh harus dibayar saat memesan. Pilihan "Bayar di tempat" dihapus, karena orang bisa memesan lalu tidak datang.
2. Mengirim formulir mencatat pesanan dan menahan jamnya 15 menit. Halaman pesanan menampilkan "Menunggu pembayaran" dengan sisa waktu dan dua cara bayar:
   - **QR:** kode QR yang membuka halaman "Dompet Main-main" di situs ini. Bisa dipindai dengan HP lain, atau dibuka lewat tombol di perangkat yang sama.
   - **Transfer bank:** nomor rekening rekaan di "Bank Main-main", dengan tombol yang membuka halaman yang sama.
3. Di Dompet Main-main tampil GOR, jam, dan total. Tekan "Bayar", lalu halaman pesanan di layar pertama berubah menjadi "Lunas" tanpa dimuat ulang.
4. Lewat 15 menit tanpa pembayaran, pesanan batal dan jamnya kosong lagi.

Setiap layar pembayaran bertuliskan "Simulasi, tanpa uang sungguhan". QR-nya berisi alamat situs, bukan data QRIS, dan tidak memakai logo QRIS, bank, atau dompet digital yang ada.

## Sisi pemilik

- Jadwal menampilkan "Menunggu bayar", "Lunas online", "Lunas", atau "Belum lunas".
- Pesanan yang lunas online tidak bisa diubah menjadi belum lunas. **(usulan)**
- Membatalkan pesanan lunas online memunculkan peringatan bahwa uangnya perlu dikembalikan (di demo ini tidak ada uangnya). **(usulan)**

## Aturan

- **(usulan)** Bayar online hanya ada di GOR contoh. Di GOR tetap hanya "Bayar di tempat", karena simulasi bisa menandai lunas tanpa uang. Database yang menolaknya, bukan hanya tampilan.
- QR memakai kode bayar tersendiri. Token pesanan tidak ikut di dalamnya, jadi orang yang memindai tidak bisa membatalkan pesanan atau melihat nama dan nomor pemesan.
- Batas 15 menit dan status lunas ditentukan database. Membayar dua kali aman: hasilnya tetap satu kali lunas. Membayar setelah batas atau setelah batal ditolak dengan pesan jelas.
- Jam yang habis batas bayarnya langsung bisa dipesan orang lain.
- Pesanan yang sudah ada dan pesanan telepon dianggap "Bayar di tempat".

## Beranda

Tambah kalimat: "Ini demo. Coba dari dua sisi: sebagai pemesan atau pemilik lapangan."

## Bukan bagian versi ini

Uang sungguhan, payment gateway, pengembalian dana, uang muka, dan kartu.

## Selesai kalau

- Memindai QR dari perangkat lain dan menekan "Bayar" membuat pesanan lunas di layar pertama tanpa dimuat ulang.
- Pesanan yang tidak dibayar melepas jamnya setelah 15 menit, dan tidak pernah terjadi dobel booking.
- GOR tetap menolak pembayaran simulasi.
- Database menolak pesanan tanpa bayar online di GOR contoh. Pesanan telepon tetap "Di tempat".
