import { pesanGalat } from '../lib/teks.mjs';

export const el = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

export function buat(tag: string, kelas = '', teks = '') {
  const e = document.createElement(tag);
  if (kelas) e.className = kelas;
  e.textContent = teks;
  return e;
}

/** Teks yang sama tidak ditulis ulang, supaya yang sedang diblok pengunjung tidak lepas tiap kali dimuat ulang. */
export function tulis(isi: Record<string, string>) {
  for (const [id, teks] of Object.entries(isi)) if (el(id).textContent !== teks) el(id).textContent = teks;
}

/** checkVisibility() belum ada di Safari sebelum 17.4. */
export const terlihat = (e: Element) => e.getClientRects().length > 0;

/** Menampilkan satu bagian [data-tampilan] dan menyembunyikan yang lain. */
export function tampilkan(id: string) {
  const tujuan = el(id);
  if (!tujuan.hidden) return;
  for (const t of document.querySelectorAll<HTMLElement>('[data-tampilan]')) t.hidden = t !== tujuan;
  tujuan.querySelector<HTMLElement>('h1')?.focus();
}

const teksMati = document.getElementById('mati-teks')?.textContent ?? '';

export function tampilkanMati(kode: string) {
  el('mati-teks').textContent = kode === 'LAYANAN_MATI' ? teksMati : pesanGalat(kode);
  tampilkan('mati');
}

/** Menulis galat di sebelah isiannya; '' berarti isiannya sah. */
export function tandai(isian: HTMLElement, galat: string) {
  el(`${isian.id}-galat`).textContent = galat;
  isian.setAttribute('aria-invalid', String(!!galat));
}

/** Menyalin tautan. Bila ditolak browser, tautannya ditampilkan di kotak untuk disalin sendiri. */
export async function salin(teks: string, kotak: HTMLInputElement) {
  try {
    await navigator.clipboard.writeText(teks);
    kotak.hidden = true;
    return 'Tautan tersalin.';
  } catch {
    kotak.hidden = false;
    kotak.value = teks;
    kotak.select();
    return 'Tautan belum tersalin. Salin sendiri dari kotak di bawah.';
  }
}

/** Panel yang menempel di bawah layar tidak boleh menutupi petak terakhir atau petak yang difokus. */
export function ukurPanel(panel: HTMLElement) {
  const ukur = () => document.documentElement.style.setProperty('--panel', `${panel.offsetHeight}px`);
  new ResizeObserver(ukur).observe(panel);
  return ukur;
}

/**
 * Menanyakan sesuatu di kotak .yakin, bukan di jendela terpisah. Kotak yang disembunyikan pihak lain
 * berarti pertanyaannya gugur, dan janjinya tidak pernah selesai.
 */
export function tanyakan(kotak: HTMLElement, teks: string): Promise<boolean> {
  kotak.querySelector('p')!.textContent = teks;
  kotak.hidden = false;
  kotak.querySelector<HTMLElement>('[data-tidak]')!.focus();
  kotak.scrollIntoView({ block: 'nearest' });
  return new Promise((jawab) => {
    const tutup = (ya: boolean) => {
      kotak.hidden = true;
      jawab(ya);
    };
    kotak.onclick = (e) => {
      const b = (e.target as HTMLElement).closest('button');
      if (b) tutup('ya' in b.dataset);
    };
    kotak.onkeydown = (e) => {
      if (e.key === 'Escape') tutup(false);
    };
  });
}
