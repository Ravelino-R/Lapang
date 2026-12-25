/**
 * Keadaan pesanan untuk pemesan. 'tempat' berarti bayar di tempat, sudah lunas atau belum.
 * @param {Pick<import('./api').Pesanan, 'status' | 'lunas' | 'metode' | 'sisa_detik'>} p
 * @returns {'menunggu' | 'lunas' | 'habis' | 'batal' | 'tempat'}
 */
export function keadaanPesanan({ status, lunas, metode, sisa_detik }) {
  if (status === 'batal') return sisa_detik === 0 ? 'habis' : 'batal';
  if (metode === 'tempat') return 'tempat';
  return lunas ? 'lunas' : 'menunggu';
}

/**
 * Sisa detik saat ini dari sisa menurut server. Waktunya dari performance.now(), karena jam perangkat bisa salah.
 * @param {number} sisa @param {number} sejak saat `sisa` diterima @param {number} kini
 */
export const sisaKini = (sisa, sejak, kini) => Math.max(0, Math.ceil(sisa - (kini - sejak) / 1000));

/** @param {number} detik */
export const tulisSisa = (detik) => `${Math.floor(detik / 60)}:${String(detik % 60).padStart(2, '0')}`;

/** Status bayar untuk pemilik. @param {Pick<import('./api').PesananHari, 'status' | 'lunas' | 'metode' | 'batas_bayar'>} p */
export function statusBayar({ status, lunas, metode, batas_bayar }) {
  if (status === 'batal') return batas_bayar ? 'Batal, waktu bayar habis' : 'Dibatalkan';
  if (metode === 'online') return lunas ? 'Lunas online' : 'Menunggu bayar';
  return lunas ? 'Lunas' : 'Belum lunas';
}

/**
 * Balasan `kirim` untuk `kode`, atau null bila alamat halaman sudah menunjuk kode lain saat balasannya tiba.
 * @template T
 * @param {string} kode @param {() => string} kodeAlamat @param {(kode: string) => Promise<T>} kirim
 * @returns {Promise<{ hasil?: T, galat?: unknown } | null>}
 */
export async function kirimSelamaTetap(kode, kodeAlamat, kirim) {
  const balasan = await kirim(kode).then((hasil) => ({ hasil }), (galat) => ({ galat }));
  return kodeAlamat() === kode ? balasan : null;
}

/** Bentuk token pesanan dan kode bayar. Alamat yang terpotong tidak perlu ditanyakan ke server. */
export const UUID = /^[\da-f]{8}(-[\da-f]{4}){3}-[\da-f]{12}$/i;
