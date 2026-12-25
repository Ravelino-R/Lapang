/** @typedef {import('./jadwal.mjs').Kunci} Kunci */
/** @typedef {{ kunci: Kunci, status: string | null }} Hasil status null berarti tidak tercatat */

/** Pengiriman yang balasannya hilang. @param {Kunci[]} ragu @param {Kunci} kunci */
export const ingat = (ragu, kunci) => (ragu.some((k) => k.token === kunci.token) ? ragu : [...ragu, kunci]);

/**
 * Menanyakan semuanya sekaligus. Yang gagal ditanyakan masuk `belum`, bukan `hasil`: itu belum pasti, bukan "tidak tercatat".
 * @param {Kunci[]} daftar @param {(kunci: Kunci) => Promise<string | null>} status
 */
export async function periksa(daftar, status) {
  /** @type {Hasil[]} */
  const hasil = [];
  /** @type {Kunci[]} */
  const belum = [];
  /** @type {unknown} */
  let gagal = null;
  await Promise.all(daftar.map((kunci) => status(kunci).then(
    (s) => hasil.push({ kunci, status: s }),
    (galat) => {
      belum.push(kunci);
      gagal ??= galat;
    },
  )));
  return { hasil, belum, gagal };
}

/**
 * Yang belum tercatat tetap di `ragu`, karena masih bisa tiba. `masuk` baru diketahui sekarang.
 * @param {{ ragu: Kunci[], tercatat: Kunci[] }} ingatan @param {Hasil[]} hasil
 */
export function setelahCek({ ragu, tercatat }, hasil) {
  const status = new Map(hasil.map((h) => [h.kunci.token, h.status]));
  const masuk = ragu.filter((k) => status.get(k.token));
  return {
    masuk,
    ragu: ragu.filter((k) => !masuk.includes(k)),
    tercatat: [...tercatat, ...masuk].filter((k) => !status.has(k.token) || status.get(k.token) === 'aktif'),
  };
}

/** Kode untuk pesanGalat() bila jam ditolak, dari pemeriksaan pesanan sendiri di jam itu. @param {{ hasil: Hasil[], gagal: unknown }} cek */
export function sebabTerisi({ hasil, gagal }) {
  if (hasil.some((h) => h.status === 'aktif')) return 'JAM_SENDIRI';
  return gagal ? 'JAM_RAGU' : 'JAM_TERISI';
}
