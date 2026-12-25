/** @param {number} n */
export const rupiah = (n) => `Rp${String(Math.round(n)).replace(/\B(?=(\d{3})+$)/g, '.')}`;

/** Harga pendek untuk petak jadwal, misalnya '80rb'. @param {number} n */
export const ribu = (n) => `${String(n / 1000).replace('.', ',')}rb`;

/** @param {number} n jam bulat, misalnya 9 menjadi '09.00' */
export const jam = (n) => `${String(n).padStart(2, '0')}.00`;

/** Nomor ponsel Indonesia sebagai '628…', atau null bila bukan. @param {string} teks */
export function rapikanWa(teks) {
  const nomor = String(teks ?? '').replace(/[\s().-]/g, '').replace(/^\+/, '').replace(/^0/, '62');
  return /^628\d{7,11}$/.test(nomor) ? nomor : null;
}

/** Sama dengan rapikan() di database. @param {string} teks */
export const rapikanNama = (teks) => teks.trim().replace(/\s+/g, ' ');

/** Nama pemesan, 2 sampai 60 huruf. @param {string} teks */
export function namaSah(teks) {
  const panjang = [...rapikanNama(teks)].length;
  return panjang >= 2 && panjang <= 60;
}

const GALAT = {
  GOR_TIDAK_ADA: 'GOR ini sudah tidak ada. GOR contoh dihapus setelah 24 jam, jadi buat yang baru lewat Coba demo.',
  JAM_TERISI: 'Jam itu baru saja diambil orang lain. Pilih jam lain.',
  JAM_SENDIRI: 'Jam itu sudah termasuk pesanan Anda sebelumnya. Pilih jam lain.',
  JAM_RAGU: 'Jam itu sudah terisi, mungkin oleh pesanan Anda sebelumnya. Itu belum bisa dipastikan karena sambungannya terputus.',
  JAM_LEWAT: 'Jam itu sudah mulai. Pilih jam yang lebih nanti.',
  JAM_HILANG: 'Jam itu sudah tidak dibuka di GOR ini. Pilih jam lain.',
  JAM_TIDAK_SAH: 'Pilih 1 sampai 4 jam berurutan di dalam jam buka.',
  TANGGAL_TIDAK_SAH: 'Pilih tanggal dari hari ini sampai 13 hari ke depan.',
  LIBUR_TIDAK_SAH: 'Tanggal libur harus dari hari ini sampai 366 hari ke depan. Pilih tanggal lain.',
  LIBUR: 'GOR libur di tanggal itu. Pilih tanggal lain.',
  NAMA_TIDAK_SAH: 'Nama berisi 2 sampai 60 huruf. Perbaiki namanya.',
  WA_TIDAK_SAH: 'Tulis nomor WhatsApp yang aktif, misalnya 0812 3456 7890.',
  PENUH: 'GOR contoh ini sudah penuh (200 pesanan). Buat demo baru untuk melanjutkan.',
  PESANAN_TIDAK_ADA: 'Pesanan tidak ditemukan. Periksa lagi kode bookingnya.',
  TIDAK_BISA_BATAL: 'Pesanan yang sudah lunas atau sudah mulai tidak bisa dibatalkan. Hubungi pengelola GOR.',
  METODE_TIDAK_SAH: 'GOR contoh ini hanya menerima bayar saat memesan. Muat ulang halamannya, lalu pesan lagi.',
  BAYAR_ONLINE_TIDAK_ADA: 'GOR ini hanya menerima bayar di tempat. Kirim lagi pesanannya bila mau membayar di tempat.',
  BAYAR_TIDAK_ADA: 'Kode bayar ini tidak berlaku. Buka halaman pesanan untuk melihat keadaannya.',
  BAYAR_HABIS: 'Waktu bayarnya sudah habis, jadi pesanan ini batal dan jamnya dilepas. Catat pesanan baru bila jamnya masih dipakai.',
  BAYAR_BATAL: 'Pesanan ini sudah dibatalkan, jadi tidak perlu dibayar. Pesan lagi bila masih ingin main.',
  SUDAH_BATAL: 'Pesanan ini sudah dibatalkan, jadi status bayarnya tidak bisa diubah. Catat pesanan baru bila jamnya masih dipakai.',
  BERTABRAKAN: 'Ada permintaan lain di saat yang sama, jadi yang ini belum tersimpan. Silakan coba lagi.',
  AKSI_TIDAK_SAH: 'Pesanan yang lunas online tidak bisa diubah menjadi belum lunas. Batalkan bila tidak jadi dipakai.',
  BUKAN_PEMILIK: 'Anda bukan pemilik GOR ini. Masuk dengan akun pemiliknya.',
  23514: 'Isiannya tidak diterima. Periksa lagi, lalu simpan ulang.', // constraint di database
  LAYANAN_MATI: 'Demo sedang istirahat karena layanannya tidak menjawab. Periksa internet Anda atau buka lagi nanti.',
  MASUK_GAGAL: 'Email atau kata sandi salah. Periksa lagi keduanya.',
  TERLALU_SERING: 'Terlalu banyak percobaan dari jaringan ini. Coba lagi nanti.',
};

/** @param {string} kode kode galat dari database atau api.ts */
export const pesanGalat = (kode) =>
  Object.hasOwn(GALAT, kode) ? GALAT[/** @type {keyof typeof GALAT} */ (kode)] : 'Ada yang tidak beres. Silakan coba lagi.';
