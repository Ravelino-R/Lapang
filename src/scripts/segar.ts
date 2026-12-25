import { sisaKini, tulisSisa } from '../lib/bayar.mjs';
import { el } from './tampilan';

/** Hitung mundur di #waktu yang selalu dimulai dari sisa menurut server. `saatHabis` dipanggil sekali tiap kali mencapai nol. */
export function pasangMundur(saatHabis: () => void) {
  let detak: ReturnType<typeof setInterval> | undefined;
  return (sisa: number | null) => {
    clearInterval(detak);
    if (sisa === null) return;
    const sejak = performance.now();
    const tulis = () => {
      const kini = sisaKini(sisa, sejak, performance.now());
      el('waktu').textContent = tulisSisa(kini);
      if (kini === 300 || kini === 60) el('suara').textContent = `Sisa waktu bayar ${kini / 60} menit.`; // tidak dibacakan tiap detik
      if (kini) return;
      clearInterval(detak);
      saatHabis();
    };
    detak = setInterval(tulis, 1000);
    tulis();
  };
}

/** Memuat ulang saat halamannya dilihat lagi, tiap 10 detik selama menunggu bayar, dan tiap 30 detik selain itu. */
export function pasangSegar(muat: () => void, bisa: () => boolean, menunggu: () => boolean) {
  const segarkan = () => {
    if (!document.hidden && bisa()) muat();
  };
  let putaran = 0;
  setInterval(() => {
    if (++putaran % 3 === 0 || menunggu()) segarkan();
  }, 10_000);
  document.addEventListener('visibilitychange', segarkan);
  addEventListener('online', segarkan);
}
