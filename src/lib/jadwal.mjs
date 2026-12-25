/** @typedef {import('./api').Jadwal} Jadwal */
/** @typedef {import('./pilihan.mjs').Pilihan} Pilihan */
/** @typedef {{ tanda: string, token: string }} Kunci token berlaku untuk satu pesanan, yaitu `tanda`-nya */

/**
 * Jam yang lebih mahal dari harga terendah lapangan itu.
 * @param {Jadwal['lapangan'][number]} lapangan
 */
export function jamRamai({ jam }) {
  const terendah = Math.min(...jam.map((j) => j.harga));
  return new Set(jam.filter((j) => j.harga > terendah).map((j) => j.jam));
}

/** @param {Jadwal} jadwal @param {Pilihan} pilihan */
const jamPilihan = (jadwal, { lapanganId, mulai, selesai }) =>
  jadwal.lapangan.find((l) => l.id === lapanganId)?.jam.filter((j) => j.jam >= mulai && j.jam < selesai) ?? [];

/**
 * Kode untuk pesanGalat() bila pilihan tidak bisa dipesan lagi menurut jadwal terbaru, atau null bila masih bisa.
 * @param {Jadwal} jadwal
 * @param {Pilihan} pilihan
 * @param {string[]} milik tanda pesanan pemesan sendiri yang sudah tercatat
 */
export function alasanLepas(jadwal, pilihan, ...milik) {
  if (jadwal.libur) return 'LIBUR';
  const jam = jamPilihan(jadwal, pilihan);
  if (jam.length < pilihan.selesai - pilihan.mulai) return 'JAM_HILANG';
  if (jam.some((j) => j.keadaan === 'lewat')) return 'JAM_LEWAT';
  const terisi = jam.filter((j) => j.keadaan === 'terisi');
  if (!terisi.length) return null;
  const sendiri = ({ jam: j }) => milik.some((m) => bertumpuk(m, tandaPesanan(jadwal.tanggal, { ...pilihan, mulai: j, selesai: j + 1 })));
  return terisi.every(sendiri) ? 'JAM_SENDIRI' : 'JAM_TERISI';
}

/** @param {Jadwal} jadwal @param {Pilihan} pilihan */
export const totalPilihan = (jadwal, pilihan) => jamPilihan(jadwal, pilihan).reduce((n, j) => n + j.harga, 0);

/**
 * Cara bayar ikut, karena server menyimpan cara bayar pertama yang dikirim dengan satu token.
 * @param {string} tanggal @param {Pilihan} pilihan @param {import('./api').Metode} [metode]
 */
export const tandaPesanan = (tanggal, { lapanganId, mulai, selesai }, metode = 'tempat') => [tanggal, lapanganId, mulai, selesai, metode].join('|');

/** Apakah dua pesanan memakai jam yang sama di lapangan dan tanggal yang sama. @param {string} a @param {string} b */
export function bertumpuk(a, b) {
  const [[tanggalA, lapanganA, mulaiA, selesaiA], [tanggalB, lapanganB, mulaiB, selesaiB]] = [a, b].map((t) => t.split('|'));
  return tanggalA === tanggalB && lapanganA === lapanganB && +mulaiA < +selesaiB && +mulaiB < +selesaiA;
}

/**
 * Kunci yang sudah ada selama pesanannya sama, supaya percobaan ulang tidak menjadi pesanan kedua.
 * @param {(Kunci | null)[]} ada yang belum pasti tercatat ditaruh paling depan
 * @param {string} tanda
 * @param {() => string} buatToken
 * @returns {Kunci}
 */
export const kunciPesanan = (ada, tanda, buatToken) =>
  ada.find((k) => k?.tanda === tanda) ?? { tanda, token: buatToken() };
