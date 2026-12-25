import { cariTelepon } from './hari.mjs';
import { tandaPesanan } from './jadwal.mjs';

/**
 * Pesanan telepon yang balasannya hilang: bisa jadi sudah tercatat, atau baru tiba nanti.
 * `dicek`: sudah pernah dicari di daftar pesanan. `diganti`: sesudahnya ada pesanan lain yang dikirim.
 * @typedef {import('./hari.mjs').Ragu & { dicek: boolean, diganti: boolean }} Tertunda
 */
/** @typedef {import('./api').IsiPesanan} IsiPesanan */

/** @param {IsiPesanan} isi */
export const tandaIsi = (isi) => tandaPesanan(isi.tanggal, { ...isi, lapanganId: isi.lapangan });

/** Sesudah `isi` tercatat, pengiriman lama untuk jam yang sama pasti ditolak database. @param {Tertunda[]} daftar @param {IsiPesanan} isi */
export const setelahTercatat = (daftar, isi) =>
  daftar.filter((r) => tandaIsi(r.isi) !== tandaIsi(isi)).map((r) => ({ ...r, diganti: true }));

/** @param {Tertunda[]} daftar @param {import('./hari.mjs').Ragu} baru @returns {Tertunda[]} */
export function tambahRagu(daftar, baru) {
  const sama = (/** @type {Tertunda} */ r) => tandaIsi(r.isi) === tandaIsi(baru.isi) && r.isi.nama === baru.isi.nama;
  const dikenal = daftar.find(sama)?.dikenal ?? baru.dikenal;
  return [...daftar.filter((r) => !sama(r)).map((r) => ({ ...r, diganti: true })), { ...baru, dikenal, dicek: false, diganti: false }];
}

/**
 * Memisahkan yang ternyata masuk dari yang belum.
 * @param {Tertunda[]} daftar
 * @param {Record<string, import('./api').PesananHari[]>} perTanggal hanya tanggal yang baru dimuat
 */
export function cocokkan(daftar, perTanggal) {
  const masuk = daftar.flatMap((ragu) => {
    const pesanan = cariTelepon(perTanggal[ragu.isi.tanggal] ?? [], ragu);
    return pesanan ? [{ pesanan, ragu }] : [];
  });
  const selesai = new Set(masuk.map((m) => tandaIsi(m.ragu.isi)));
  const sisa = daftar
    .filter((r) => !selesai.has(tandaIsi(r.isi)))
    .map((r) => ({ ...r, dicek: r.dicek || r.isi.tanggal in perTanggal }));
  return { masuk, sisa };
}
