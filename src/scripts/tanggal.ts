import { hariIni, labelTanggal } from '../lib/waktu.mjs';
import { buat } from './tampilan';

/** Deret tombol tanggal. Tombolnya hanya diganti bila tanggal di deret itu berubah. */
export function gambarDeret(deret: HTMLElement, semua: string[], hari: string, tandaiHariIni = false) {
  const kini = tandaiHariIni ? hariIni() : '';
  const tanda = `${semua[0]}|${semua.length}|${kini}`;
  if (deret.dataset.tanda !== tanda) {
    deret.dataset.tanda = tanda;
    const fokus = deret.contains(document.activeElement) && (document.activeElement as HTMLElement).dataset.tanggal;
    deret.replaceChildren(
      ...semua.map((tanggal) => {
        const [nama, angka] = labelTanggal(tanggal).split(' ');
        const b = buat('button') as HTMLButtonElement;
        b.type = 'button';
        b.dataset.tanggal = tanggal;
        b.setAttribute('aria-label', labelTanggal(tanggal) + (tanggal === kini ? ', hari ini' : ''));
        b.append(buat('span', tanggal === kini ? 'kini' : '', tanggal === kini ? 'Hari ini' : nama), buat('b', '', angka));
        return b;
      }),
    );
    if (fokus) (deret.querySelector<HTMLElement>(`[data-tanggal="${fokus}"]`) ?? deret.querySelector<HTMLElement>(`[data-tanggal="${hari}"]`))?.focus();
  }
  for (const b of deret.querySelectorAll('button')) b.setAttribute('aria-pressed', String(b.dataset.tanggal === hari));
}
