import { ringkasan, type Ringkasan } from '../lib/api';
import { batangJam, labelMinggu } from '../lib/ringkas.mjs';
import { jam, pesanGalat, rupiah } from '../lib/teks.mjs';
import { hariIni, senin, tambahHari } from '../lib/waktu.mjs';
import type { Induk } from './pemilik';
import { buat, el } from './tampilan';

export function pasangRingkasan(induk: Induk) {
  let mingguIni = senin(hariIni());
  let minggu = mingguIni;
  let tampil = ''; // Senin dari minggu yang angkanya sedang tampil
  let urutan = 0;

  const kabar = (teks: string) => (el('m-kabar').textContent = teks);

  function gambarMinggu() {
    el('m-judul').textContent = minggu === mingguIni ? 'Minggu ini' : 'Ringkasan minggu';
    el('m-label').textContent = labelMinggu(minggu);
    el('m-isi').classList.toggle('basi', !!tampil && tampil !== minggu);
  }

  function gambar(r: Ringkasan) {
    el('m-pendapatan').textContent = rupiah(r.pendapatan);
    el('m-jumlah').textContent = String(r.jumlah);
    const { batang, tersibuk } = batangJam(r.per_jam);
    el('m-kosong').hidden = r.jumlah > 0;
    el('m-batang').hidden = !r.jumlah;
    el('m-tersibuk').textContent = tersibuk.length ? `Paling ramai: ${tersibuk.map(jam).join(', ')}.` : '';
    el('m-baris').replaceChildren(
      ...batang.map((b) => {
        const baris = buat('tr');
        const kepala = buat('th', '', jam(b.jam));
        kepala.setAttribute('scope', 'row');
        const isi = buat('td');
        const balok = buat('span', 'balok');
        balok.style.setProperty('--persen', String(b.persen));
        isi.append(balok, buat('b', '', String(b.terpesan)));
        baris.append(kepala, isi);
        return baris;
      }),
    );
  }

  async function muat() {
    const ini = minggu;
    const nomor = ++urutan;
    const usang = () => nomor !== urutan || ini !== minggu;
    try {
      const r = await ringkasan(ini);
      if (usang()) return;
      tampil = ini;
      kabar('');
      gambar(r);
      el('m-isi').hidden = false;
      gambarMinggu();
    } catch (galat) {
      if (usang()) return;
      const kode = induk.tolak(galat);
      if (!kode) return;
      const sebab = kode === 'LAYANAN_MATI' ? 'Ringkasan belum bisa dimuat. Periksa internet Anda.' : pesanGalat(kode);
      kabar(tampil ? `${sebab} Angka yang tampil dari ${labelMinggu(tampil)} dan mungkin sudah berubah.` : sebab);
    }
  }

  function pindah(n: number) {
    minggu = tambahHari(minggu, n);
    gambarMinggu();
    muat();
  }
  el('m-lalu').addEventListener('click', () => pindah(-7));
  el('m-depan').addEventListener('click', () => pindah(7));
  gambarMinggu();

  return {
    muatBilaTampil() {
      if (!el('utama').hidden && !el('p-ringkasan').hidden) muat();
    },
    gantiHari() {
      const baru = senin(hariIni());
      if (baru === mingguIni) return;
      if (minggu === mingguIni) minggu = baru;
      mingguIni = baru;
      gambarMinggu();
    },
  };
}
