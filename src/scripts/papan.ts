import { jam } from '../lib/teks.mjs';
import { buat } from './tampilan';

type Bentuk = { buka: number; tutup: number; lapangan: { id: string; nama: string }[] };

const peran = <T extends HTMLElement>(e: T, role: string) => (e.setAttribute('role', role), e);

/** Papan jadwal: satu kolom per lapangan, satu baris per jam. Dipakai pemesan dan pemilik. */
export function buatPapan(wadah: HTMLElement, label: string) {
  let bentuk = '';
  let petak = new Map<string, HTMLElement>();

  const ambil = (lapangan: string, j: number) => petak.get(`${lapangan}|${j}`);

  /** Tombol di petak itu, atau tombol yang memanjang sampai ke petak itu (data-induk). */
  function tombol(lapangan: string, j: number): HTMLElement | null {
    const p = ambil(lapangan, j);
    if (p?.dataset.induk) return tombol(lapangan, +p.dataset.induk);
    return p?.querySelector<HTMLElement>('[data-jam]') ?? null;
  }

  /** Papan baru hanya bila lapangan atau jam bukanya berubah; selain itu petaknya diperbarui di tempat. */
  function susun({ buka, tutup, lapangan }: Bentuk) {
    const baru = JSON.stringify([buka, tutup, lapangan.map((l) => [l.id, l.nama])]);
    if (baru === bentuk) return;
    bentuk = baru;
    petak = new Map();

    const nama = peran(buat('div', 'baris'), 'row');
    nama.append(peran(buat('span', 'jam'), 'columnheader'), ...lapangan.map((l) => peran(buat('span', l.nama.length > 8 ? 'panjang' : '', l.nama), 'columnheader')));
    nama.firstElementChild!.append(buat('span', 'sr', 'Jam'));
    const kepala = peran(buat('div', 'nama'), 'rowgroup');
    kepala.append(nama);

    const gulir = peran(buat('div', 'gulir'), 'rowgroup');
    for (let j = buka; j < tutup; j++) {
      const baris = peran(buat('div', 'baris'), 'row');
      baris.append(peran(buat('div', 'jam', jam(j)), 'rowheader'));
      for (const l of lapangan) {
        const p = peran(buat('div', 'petak'), 'cell');
        petak.set(`${l.id}|${j}`, p);
        baris.append(p);
      }
      gulir.append(baris);
    }
    gulir.addEventListener('scroll', () => (kepala.scrollLeft = gulir.scrollLeft), { passive: true });

    const papan = peran(buat('div', 'papan'), 'table');
    papan.setAttribute('aria-label', label);
    papan.append(kepala, gulir);
    wadah.style.setProperty('--n', String(lapangan.length));
    wadah.replaceChildren(papan);
  }

  wadah.addEventListener('keydown', (e) => {
    const arah = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }[e.key];
    const { lapangan, jam: j } = (e.target as HTMLElement).dataset;
    if (!arah || !j || e.altKey || e.ctrlKey || e.metaKey) return;
    e.preventDefault();
    const kolom = [...new Set([...petak.keys()].map((k) => k.split('|')[0]))];
    // Lompati petak yang tidak bisa diketuk.
    for (let x = kolom.indexOf(lapangan!) + arah[0], y = +j + arah[1]; petak.has(`${kolom[x]}|${y}`); x += arah[0], y += arah[1]) {
      const tujuan = tombol(kolom[x], y);
      if (tujuan && tujuan !== e.target) return tujuan.focus();
    }
  });

  return {
    ambil,
    tombol,

    /** Papan yang disusun ulang mengganti semua tombol, jadi fokusnya dikembalikan ke petak yang sama. */
    gambar(isi: Bentuk, isiPetaknya: () => void) {
      const fokus = (document.activeElement as HTMLElement).dataset;
      susun(isi);
      isiPetaknya();
      if (fokus.jam && document.activeElement === document.body) tombol(fokus.lapangan!, +fokus.jam)?.focus({ preventScroll: true });
    },

    kosongkan(pesan: string) {
      bentuk = '';
      wadah.replaceChildren(buat('p', 'libur', pesan));
    },

    /** Isi petak: tombol atau tulisan biasa. `teks` null bila pemanggil yang mengisinya. */
    isi(p: HTMLElement, teks: string | null, tombolkah: boolean) {
      let isi = p.firstElementChild as HTMLElement | null;
      if (!isi || (isi.tagName === 'BUTTON') !== tombolkah) {
        const fokus = p.contains(document.activeElement);
        isi = buat(tombolkah ? 'button' : 'span');
        p.replaceChildren(isi);
        if (fokus) {
          p.tabIndex = -1;
          p.focus({ preventScroll: true });
        }
      }
      if (teks !== null && isi.textContent !== teks) isi.textContent = teks;
      isi.classList.toggle('panjang', (teks?.length ?? 0) > 6);
      return isi;
    },

    /** Tulisan "Jam ramai" di awal tiap rentang ramai. */
    tandaiRamai(buka: number, ramai: (j: number) => boolean) {
      for (const [i, sel] of wadah.querySelectorAll('.gulir .jam').entries()) {
        const j = buka + i;
        const perlu = ramai(j) && !ramai(j - 1);
        if (!perlu) sel.querySelector('small')?.remove();
        else if (!sel.querySelector('small')) sel.append(buat('small', '', 'Jam ramai'));
      }
    },

    saatDiketuk(ketuk: (lapangan: string, jam: number) => void) {
      wadah.addEventListener('click', (e) => {
        const { lapangan, jam: j } = (e.target as HTMLElement).closest<HTMLElement>('[data-jam]')?.dataset ?? {};
        if (lapangan && j) ketuk(lapangan, +j);
      });
    },
  };
}
