import { encode } from 'uqr';

const PENANDA = 7; // sisi penanda di tiga sudut

/**
 * Titik QR untuk digambar sendiri, dalam satuan petak. Bagian tengahnya dikosongkan untuk kok: kurang dari 6%,
 * sedangkan tingkat koreksi H memulihkan sampai sekitar 30%.
 * @param {string} isi
 */
export function susunQr(isi) {
  const { data, size: lebar } = encode(isi, { ecc: 'H', border: 0 });
  const sisi = Math.floor(lebar * 0.22) | 1; // ganjil seperti lebar QR, jadi bisa tepat di tengah
  const lubang = { x: (lebar - sisi) / 2, lebar: sisi };
  const penanda = [[0, 0], [lebar - PENANDA, 0], [0, lebar - PENANDA]];

  const diPenanda = (/** @type {number} */ x, /** @type {number} */ y) =>
    penanda.some(([a, b]) => x >= a && x < a + PENANDA && y >= b && y < b + PENANDA);
  const diLubang = (/** @type {number} */ n) => n >= lubang.x && n < lubang.x + lubang.lebar;

  const titik = data.flatMap((baris, y) =>
    baris.flatMap((gelap, x) => (gelap && !diPenanda(x, y) && !(diLubang(x) && diLubang(y)) ? [[x, y]] : [])),
  );
  return { lebar, titik, penanda, lubang };
}
