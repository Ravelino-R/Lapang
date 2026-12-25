import { GalatLapang, buatDemo, masukDemo } from '../lib/api';
import { pesanGalat } from '../lib/teks.mjs';
import { url } from '../site';
import { tampilkanMati } from './tampilan';

/** Tombol [data-demo] menyiapkan GOR contoh, lalu membuka halaman yang tertulis di atributnya. */
export function pasangTombolDemo() {
  const semua = document.querySelectorAll<HTMLButtonElement>('[data-demo]');
  const kabar = document.querySelector<HTMLElement>('[data-kabar]')!;
  let sibuk = false;

  for (const tombol of semua) {
    const label = tombol.querySelector<HTMLElement>('[data-label]')!;
    const teks = label.textContent;
    tombol.addEventListener('click', async () => {
      if (sibuk) return;
      sibuk = true;
      for (const t of semua) t.setAttribute('aria-disabled', 'true');
      label.textContent = 'Menyiapkan…';
      kabar.textContent = 'Menyiapkan GOR contoh.';
      try {
        await masukDemo();
        const tujuan = new URL(`${url(tombol.dataset.demo)}#${await buatDemo()}`, location.href).href;
        if (tujuan === location.href) location.reload();
        else location.href = tujuan;
      } catch (galat) {
        sibuk = false;
        for (const t of semua) t.removeAttribute('aria-disabled');
        label.textContent = teks;
        kabar.textContent = '';
        if (!(galat instanceof GalatLapang)) throw galat;
        if (galat.kode === 'LAYANAN_MATI') tampilkanMati(galat.kode);
        else kabar.textContent = pesanGalat(galat.kode);
      }
    });
  }
}

/** Halaman yang dihidupkan lagi oleh tombol Kembali masih membawa keadaan lamanya. */
export const muatUlangSaatKembali = () =>
  addEventListener('pageshow', (e) => {
    if (e.persisted) location.reload();
  });
