export const el = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

export function buat(tag: string, kelas = '', teks = '') {
  const e = document.createElement(tag);
  if (kelas) e.className = kelas;
  e.textContent = teks;
  return e;
}

/** Menampilkan satu bagian [data-tampilan] dan menyembunyikan yang lain. */
export function tampilkan(id: string) {
  const tujuan = el(id);
  if (!tujuan.hidden) return;
  for (const t of document.querySelectorAll<HTMLElement>('[data-tampilan]')) t.hidden = t !== tujuan;
  tujuan.querySelector<HTMLElement>('h1')?.focus();
}
