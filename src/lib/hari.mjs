import { rapikanNama } from './teks.mjs';

/** @typedef {import('./api').Gor} Gor */
/** @typedef {import('./api').Jadwal} Jadwal */
/** @typedef {import('./api').PesananHari} PesananHari */
/** @typedef {'pesanan' | 'kosong' | 'terisi' | 'lewat' | 'tutup' | 'libur'} Jenis */
/** @typedef {{ jam: number, jenis: Jenis, harga?: number, pesanan?: PesananHari }} Petak */
/** @typedef {{ isi: import('./api').IsiPesanan, dikenal: Set<string> }} Ragu terkirim tanpa balasan; `dikenal` berisi id pesanan sebelum mengirim */

/**
 * Papan satu hari untuk pemilik. Pesanan yang masih berlaku selalu tampil, juga saat libur, di luar jam buka,
 * atau di lapangan nonaktif. `jadwal` null untuk tanggal yang tidak bisa dipesan lagi.
 * @param {{ gor: Pick<Gor, 'jam_buka' | 'jam_tutup' | 'libur' | 'lapangan'>, jadwal: Pick<Jadwal, 'libur' | 'lapangan'> | null, pesanan: PesananHari[], tanggal: string }} hari
 */
export function papanHari({ gor, jadwal, pesanan, tanggal }) {
  const aktif = pesanan.filter((p) => p.status === 'aktif');
  const libur = jadwal?.libur || gor.libur.includes(tanggal);
  const buka = Math.min(gor.jam_buka, ...aktif.map((p) => p.jam_mulai));
  const tutup = Math.max(gor.jam_tutup, ...aktif.map((p) => p.jam_selesai));

  const lapangan = gor.lapangan
    .filter((l) => l.aktif || aktif.some((p) => p.lapangan_id === l.id))
    .map((l) => {
      const jadwalnya = jadwal?.lapangan.find((x) => x.id === l.id)?.jam;
      /** @returns {Petak} */
      const petak = (/** @type {number} */ jam) => {
        const milik = aktif.find((p) => p.lapangan_id === l.id && jam >= p.jam_mulai && jam < p.jam_selesai);
        if (milik) return { jam, jenis: 'pesanan', pesanan: milik };
        if (libur) return { jam, jenis: 'libur' };
        const j = jadwalnya?.find((x) => x.jam === jam);
        if (j) return { jam, jenis: j.keadaan, harga: j.harga };
        const dibuka = !jadwal && l.aktif && jam >= gor.jam_buka && jam < gor.jam_tutup;
        return { jam, jenis: dibuka ? 'lewat' : 'tutup' };
      };
      return { id: l.id, nama: l.nama, aktif: l.aktif, petak: Array.from({ length: tutup - buka }, (_, i) => petak(buka + i)) };
    });
  return { buka, tutup, libur, lapangan };
}

/** @param {PesananHari[]} pesanan */
export function hitungHari(pesanan) {
  const aktif = pesanan.filter((p) => p.status === 'aktif');
  const belum = aktif.filter((p) => !p.lunas);
  const menunggu = belum.filter((p) => p.metode === 'online').length;
  return { jumlah: aktif.length, belumLunas: belum.length - menunggu, menunggu };
}

/** Pesanan telepon yang balasannya hilang, bila ternyata tercatat. @param {PesananHari[]} pesanan @param {Ragu} ragu */
export const cariTelepon = (pesanan, { isi, dikenal }) =>
  pesanan.find(
    (p) =>
      !dikenal.has(p.id) && p.asal === 'telepon' && p.lapangan_id === isi.lapangan &&
      p.jam_mulai === isi.mulai && p.jam_selesai === isi.selesai && p.nama === rapikanNama(isi.nama),
  );
