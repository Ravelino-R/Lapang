// Tanggal ditulis 'YYYY-MM-DD' dan selalu menurut Jakarta, apa pun zona waktu browsernya.
const zona = 'Asia/Jakarta';
const isoJakarta = new Intl.DateTimeFormat('en-CA', { timeZone: zona, year: 'numeric', month: '2-digit', day: '2-digit' });
const pendek = new Intl.DateTimeFormat('id-ID', { timeZone: zona, weekday: 'short', day: 'numeric', month: 'short' });

const siang = (tanggal) => new Date(`${tanggal}T12:00:00+07:00`);

export const hariIni = (sekarang = new Date()) => isoJakarta.format(sekarang);

/** @param {string} tanggal @param {number} n */
export const tambahHari = (tanggal, n) => hariIni(new Date(siang(tanggal).getTime() + n * 864e5));

/** Senin pada minggu tanggal itu; minggu berjalan Senin sampai Minggu. @param {string} tanggal */
export const senin = (tanggal) => tambahHari(tanggal, -((siang(tanggal).getUTCDay() + 6) % 7));

/** Misalnya 'Sab 26 Des'. @param {string} tanggal */
export function labelTanggal(tanggal) {
  const bagian = Object.fromEntries(pendek.formatToParts(siang(tanggal)).map((b) => [b.type, b.value]));
  return `${bagian.weekday} ${bagian.day} ${bagian.month}`;
}

/**
 * Sisa waktu GOR contoh, '' bila sudah habis, atau null untuk GOR tetap.
 * @param {string | null} kedaluwarsa
 */
export function sisaDemo(kedaluwarsa, sekarang = new Date()) {
  if (!kedaluwarsa) return null;
  const sisa = new Date(kedaluwarsa).getTime() - sekarang.getTime();
  if (sisa <= 0) return '';
  const menit = Math.floor(sisa / 6e4);
  const bagian = [[Math.floor(menit / 60), 'jam'], [menit % 60, 'menit']].filter(([n]) => n);
  return bagian.map((b) => b.join(' ')).join(' ') || 'kurang dari 1 menit';
}
