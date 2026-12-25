import { rapikanNama } from './teks.mjs';
import { labelTanggal, tambahHari } from './waktu.mjs';

// Batasnya sama dengan constraint di supabase/migrations/0001_tabel.sql.
const HARGA_TERTINGGI = 2 ** 31 - 1;

/** '80.000' atau '80000' menjadi 80000; null bila bukan rupiah bulat. @param {string} teks */
export function bacaHarga(teks) {
  const angka = teks.replace(/\s|rp/gi, '');
  if (!/^(\d+|\d{1,3}(\.\d{3})+)$/.test(angka)) return null;
  const n = Number(angka.replaceAll('.', ''));
  return n <= HARGA_TERTINGGI ? n : null;
}

/** @param {number} n */
export const tulisHarga = (n) => String(n).replace(/\B(?=(\d{3})+$)/g, '.');

/** @param {string} nama */
const galatNama = (nama) => {
  const panjang = [...rapikanNama(nama)].length;
  return panjang >= 1 && panjang <= 60 ? '' : 'Isi nama, paling panjang 60 huruf.';
};

/** @param {Record<string, string>} galat */
const yangSalah = (galat) => Object.fromEntries(Object.entries(galat).filter(([, teks]) => teks));

/** Pesan galat menurut nama isian; kosong berarti sah. @param {import('./api').IsiGor} g */
export const periksaGor = (g) =>
  yangSalah({
    nama: galatNama(g.nama),
    jam_tutup: g.jam_buka < g.jam_tutup && g.jam_tutup <= 24 ? '' : 'Jam tutup harus sesudah jam buka.',
    ramai_selesai: g.ramai_mulai <= g.ramai_selesai && g.ramai_selesai <= 24 ? '' : 'Jam ramai selesai tidak boleh sebelum mulainya.',
  });

/** Hari libur terakhir yang bisa ditambah; sama dengan batas di 0005_batas_demo.sql. @param {string} hariIni */
export const liburTerakhir = (hariIni) => tambahHari(hariIni, 366);

/** Pesan galat, atau '' bila sah. @param {string} tanggal '' bila belum diisi @param {string[]} daftar yang sudah libur @param {string} hariIni */
export function periksaLibur(tanggal, daftar, hariIni) {
  const akhir = liburTerakhir(hariIni);
  if (!tanggal || tanggal < hariIni || tanggal > akhir) return `Pilih tanggal dari hari ini sampai ${labelTanggal(akhir)} ${akhir.slice(0, 4)}.`;
  return daftar.includes(tanggal) ? 'Tanggal itu sudah libur.' : '';
}

/** @param {{ nama: string, harga_biasa: number | null, harga_ramai: number | null }} l harga dari bacaHarga() */
export const periksaLapangan = (l) => {
  const galatHarga = (/** @type {number | null} */ n) => (n === null ? 'Tulis harga dalam rupiah bulat, misalnya 80.000.' : '');
  return yangSalah({ nama: galatNama(l.nama), harga_biasa: galatHarga(l.harga_biasa), harga_ramai: galatHarga(l.harga_ramai) });
};
