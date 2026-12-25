/**
 * Kode untuk pesanGalat() dari galat supabase-js. Galat database tidak membawa status HTTP, jadi diberikan terpisah.
 * @param {{ code?: string, message?: string, name?: string, status?: number }} galat
 * @param {number} [status]
 * @returns {string}
 */
export function kodeGalat(galat, status = galat.status) {
  if (galat.code === 'P0001' && galat.message) return galat.message; // raise exception di fungsi SQL
  if (galat.code === 'invalid_credentials') return 'MASUK_GAGAL';
  // Satu-satunya baris yang ditambahkan langsung adalah hari libur; batas tanggalnya di 0005_batas_demo.sql.
  if (galat.code === '42501' && galat.message?.includes('row-level security')) return 'LIBUR_TIDAK_SAH';
  if (galat.code === '40P01') return 'BERTABRAKAN'; // deadlock: transaksinya dibatalkan seluruhnya
  if (status === 429) return 'TERLALU_SERING';
  // 0 = tidak ada balasan. AuthUnknownError = balasan login bukan JSON, misalnya halaman "proyek dijeda".
  if (status === 0 || (status ?? 0) >= 500 || galat.name === 'AuthUnknownError') return 'LAYANAN_MATI';
  return String(galat.code || 'TIDAK_DIKENAL'); // code milik DOMException berupa angka
}
