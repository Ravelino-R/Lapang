import { labelTanggal, tambahHari } from './waktu.mjs';

/** @param {import('./api').Ringkasan['per_jam']} perJam */
export function batangJam(perJam) {
  const terbanyak = Math.max(...perJam.map((j) => j.terpesan));
  return {
    batang: perJam.map((j) => ({ ...j, persen: terbanyak && Math.round((j.terpesan / terbanyak) * 100) })),
    tersibuk: terbanyak ? perJam.filter((j) => j.terpesan === terbanyak).map((j) => j.jam) : [],
  };
}

/** @param {string} senin */
export const labelMinggu = (senin) => `${labelTanggal(senin)} – ${labelTanggal(tambahHari(senin, 6))}`;
