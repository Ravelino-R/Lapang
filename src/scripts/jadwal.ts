import type { Jadwal } from '../lib/api';
import { jamRamai } from '../lib/jadwal.mjs';
import type { Pilihan } from '../lib/pilihan.mjs';
import { jam, ribu, rupiah } from '../lib/teks.mjs';
import { labelTanggal } from '../lib/waktu.mjs';
import { buat, el } from './tampilan';

const wadah = el('jadwal');
const lanjut = buat('button', 'lanjut', 'Lanjut pesan') as HTMLButtonElement;
lanjut.type = 'button';

let bentuk = '';
let petak = new Map<string, HTMLElement>();

const peran = <T extends HTMLElement>(e: T, role: string) => (e.setAttribute('role', role), e);

/** Papan baru hanya bila lapangan atau jam bukanya berubah; selain itu petaknya diperbarui di tempat. */
function susun(data: Jadwal) {
  const baru = JSON.stringify([data.jam_buka, data.jam_tutup, data.lapangan.map((l) => [l.id, l.nama])]);
  if (baru === bentuk) return;
  bentuk = baru;
  petak = new Map();

  const nama = peran(buat('div', 'baris'), 'row');
  nama.append(peran(buat('span', 'jam'), 'columnheader'), ...data.lapangan.map((l) => peran(buat('span', l.nama.length > 8 ? 'panjang' : '', l.nama), 'columnheader')));
  nama.firstElementChild!.append(buat('span', 'sr', 'Jam'));
  const kepala = peran(buat('div', 'nama'), 'rowgroup');
  kepala.append(nama);

  const gulir = peran(buat('div', 'gulir'), 'rowgroup');
  for (let j = data.jam_buka; j < data.jam_tutup; j++) {
    const baris = peran(buat('div', 'baris'), 'row');
    baris.append(peran(buat('div', 'jam', jam(j)), 'rowheader'));
    for (const l of data.lapangan) {
      const p = peran(buat('div', 'petak'), 'cell');
      petak.set(`${l.id}|${j}`, p);
      baris.append(p);
    }
    gulir.append(baris);
  }
  gulir.addEventListener('scroll', () => (kepala.scrollLeft = gulir.scrollLeft), { passive: true });

  const papan = peran(buat('div', 'papan'), 'table');
  papan.setAttribute('aria-label', 'Jam kosong tiap lapangan. Tombol panah berpindah antarjam.');
  papan.append(kepala, gulir);
  wadah.style.setProperty('--n', String(data.lapangan.length));
  wadah.replaceChildren(papan);
}

function isiPetak(p: HTMLElement, teks: string, tombol: boolean) {
  let isi = p.firstElementChild as HTMLElement | null;
  if (!isi || (isi.tagName === 'BUTTON') !== tombol) {
    const fokus = p.contains(document.activeElement);
    isi = buat(tombol ? 'button' : 'span');
    p.replaceChildren(isi);
    if (fokus) {
      p.tabIndex = -1;
      p.focus({ preventScroll: true });
    }
  }
  if (isi.textContent !== teks) isi.textContent = teks;
  isi.classList.toggle('panjang', teks.length > 6);
  return isi;
}

export function gambarJadwal(data: Jadwal, pilihan: Pilihan | null) {
  const pesan = data.libur
    ? `GOR libur di ${labelTanggal(data.tanggal)}. Pilih tanggal lain.`
    : data.lapangan.length ? '' : 'Belum ada lapangan yang dibuka di GOR ini.';
  if (pesan) {
    bentuk = '';
    wadah.replaceChildren(buat('p', 'libur', pesan));
    return;
  }

  // Papan yang disusun ulang mengganti semua tombol, jadi ingat dulu yang sedang difokus.
  const fokus = (document.activeElement as HTMLElement).dataset;
  susun(data);

  const ramai = data.lapangan.map(jamRamai);
  for (const [i, l] of data.lapangan.entries()) {
    for (const j of l.jam) {
      const p = petak.get(`${l.id}|${j.jam}`);
      if (!p) continue;
      const mahal = ramai[i].has(j.jam);
      const dipilih = pilihan?.lapanganId === l.id && j.jam >= pilihan.mulai && j.jam < pilihan.selesai;
      const kelas = {
        ramai: mahal,
        awal: j.jam === data.jam_buka || mahal !== ramai[i].has(j.jam - 1),
        akhir: j.jam === data.jam_tutup - 1,
        sambung: dipilih && j.jam < pilihan.selesai - 1,
        lewat: j.keadaan === 'lewat',
      };
      for (const [nama, ada] of Object.entries(kelas)) p.classList.toggle(nama, ada);

      const isi = isiPetak(p, j.keadaan === 'kosong' ? ribu(j.harga) : j.keadaan, j.keadaan === 'kosong');
      if (isi.tagName === 'BUTTON') {
        Object.assign(isi.dataset, { lapangan: l.id, jam: j.jam });
        isi.setAttribute('aria-pressed', String(dipilih));
        isi.setAttribute('aria-label', `${l.nama}, ${jam(j.jam)}, ${rupiah(j.harga)}${mahal ? ', jam ramai' : ''}`);
      }

      const kok = p.querySelector('.kok');
      const perluKok = dipilih && j.jam === pilihan.mulai;
      if (perluKok && !kok) p.append(el<HTMLTemplateElement & HTMLElement>('kok').content.cloneNode(true));
      if (!perluKok) kok?.remove();
      if (dipilih && j.jam === pilihan.selesai - 1 && lanjut.parentElement !== p) p.append(lanjut);
    }
  }
  if (!pilihan) lanjut.remove();

  const adaRamai = (j: number) => ramai.some((r) => r.has(j));
  for (const [i, sel] of wadah.querySelectorAll('.gulir .jam').entries()) {
    const j = data.jam_buka + i;
    const perlu = adaRamai(j) && !adaRamai(j - 1);
    if (!perlu) sel.querySelector('small')?.remove();
    else if (!sel.querySelector('small')) sel.append(buat('small', '', 'Jam ramai'));
  }

  if (fokus.jam && document.activeElement === document.body) tombolJam(fokus.lapangan!, +fokus.jam)?.focus({ preventScroll: true });
}

const tombolJam = (lapangan: string, j: number) => petak.get(`${lapangan}|${j}`)?.querySelector<HTMLElement>('[data-jam]');

wadah.addEventListener('keydown', (e) => {
  const arah = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }[e.key];
  const { lapangan, jam: j } = (e.target as HTMLElement).dataset;
  if (!arah || !j || e.altKey || e.ctrlKey || e.metaKey) return;
  e.preventDefault();
  const kunci = [...petak.keys()].map((k) => k.split('|'));
  const kolom = [...new Set(kunci.map(([l]) => l))];
  // Lompati petak yang tidak bisa dipesan.
  for (let x = kolom.indexOf(lapangan!) + arah[0], y = +j + arah[1]; petak.has(`${kolom[x]}|${y}`); x += arah[0], y += arah[1]) {
    const tujuan = tombolJam(kolom[x], y);
    if (tujuan) return tujuan.focus();
  }
});

export function saatJadwalDiketuk(ketuk: (lapanganId: string, jam: number) => void, bukaForm: () => void) {
  lanjut.addEventListener('click', bukaForm);
  wadah.addEventListener('click', (e) => {
    const { lapangan, jam: j } = (e.target as HTMLElement).closest<HTMLElement>('[data-jam]')?.dataset ?? {};
    if (lapangan && j) ketuk(lapangan, +j);
  });
}
