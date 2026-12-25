import { encode } from 'uqr';

const PENANDA = 7; // sisi penanda di tiga sudut
const LUBANG = 7; // ruang kok; merusak paling banyak separuh yang bisa dipulihkan tingkat koreksi M, lihat qr.test.mjs

/** @typedef {[x: number, y: number, bulat: boolean[]]} Titik `bulat`: sudut kiri atas, kanan atas, kanan bawah, kiri bawah */

/**
 * Titik QR untuk digambar sendiri, dalam satuan petak. Bagian tengahnya dikosongkan untuk kok.
 * @param {string} isi
 */
export function susunQr(isi) {
  const { data, size: lebar } = encode(isi, { ecc: 'M', border: 0 });
  const lubang = { x: (lebar - LUBANG) / 2, lebar: LUBANG };
  const penanda = [[0, 0], [lebar - PENANDA, 0], [0, lebar - PENANDA]];

  const diPenanda = (/** @type {number} */ x, /** @type {number} */ y) =>
    penanda.some(([a, b]) => x >= a && x < a + PENANDA && y >= b && y < b + PENANDA);
  const diLubang = (/** @type {number} */ n) => n >= lubang.x && n < lubang.x + lubang.lebar;
  const kosong = (/** @type {number} */ x, /** @type {number} */ y) =>
    !data[y]?.[x] || diPenanda(x, y) || (diLubang(x) && diLubang(y));

  /** @type {Titik[]} */
  const titik = [];
  for (let y = 0; y < lebar; y++) for (let x = 0; x < lebar; x++) {
    if (kosong(x, y)) continue;
    const [atas, kanan, bawah, kiri] = [kosong(x, y - 1), kosong(x + 1, y), kosong(x, y + 1), kosong(x - 1, y)];
    titik.push([x, y, [atas && kiri, atas && kanan, bawah && kanan, bawah && kiri]]);
  }
  return { lebar, titik, penanda, lubang };
}
