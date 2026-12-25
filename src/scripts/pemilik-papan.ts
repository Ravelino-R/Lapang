import type { Gor } from '../lib/api';
import { statusBayar } from '../lib/bayar.mjs';
import type { papanHari, Petak } from '../lib/hari.mjs';
import type { Pilihan } from '../lib/pilihan.mjs';
import { jam, ribu, rupiah } from '../lib/teks.mjs';
import { buatPapan } from './papan';
import { buat, el } from './tampilan';

const papan = buatPapan(el('jadwal'), 'Jadwal dan pesanan tiap lapangan. Tombol panah berpindah antarpetak.');
const lanjut = buat('button', 'lanjut', 'Isi nama') as HTMLButtonElement;
lanjut.type = 'button';

export const tombolPetak = papan.tombol;

/** Tombol pesanan dibuat sekali di jam pertamanya, lalu memanjang menutupi jam berikutnya. */
function isiPesanan(p: HTMLElement, { jam: j, pesanan }: Petak, lapangan: string, terbuka: boolean) {
  const { nama, lunas, jam_mulai, jam_selesai } = pesanan!;
  if (j !== jam_mulai) {
    const isi = papan.isi(p, `lanjutan ${nama}`, false);
    isi.classList.add('sr');
    p.dataset.induk = String(jam_mulai);
    return;
  }
  const isi = papan.isi(p, null, true);
  const ket = statusBayar(pesanan!);
  if (isi.textContent !== nama + ket) isi.replaceChildren(buat('b', '', nama), buat('small', '', ket));
  isi.className = lunas ? 'isian' : 'isian belum';
  isi.style.setProperty('--lama', String(jam_selesai - jam_mulai));
  isi.setAttribute('aria-pressed', String(terbuka));
  isi.setAttribute('aria-label', `${lapangan}, ${jam(jam_mulai)}–${jam(jam_selesai)}, ${nama}, ${ket.toLowerCase()}`);
}

const TULISAN = { terisi: 'terisi', lewat: 'lewat', tutup: 'tutup', libur: 'libur' };

export function gambarPapan(hari: ReturnType<typeof papanHari>, gor: Gor, pilihan: Pilihan | null, terbuka: string | null) {
  if (!hari.lapangan.length) return papan.kosongkan('Belum ada lapangan yang dibuka. Buka salah satu di tab Pengaturan.');
  const { buka, tutup } = hari;
  const ramai = (j: number) => j >= gor.ramai_mulai && j < gor.ramai_selesai;
  const lapangan = hari.lapangan.map((l) => ({ id: l.id, nama: l.aktif ? l.nama : `${l.nama} (nonaktif)` }));

  papan.gambar({ buka, tutup, lapangan }, () => {
    for (const l of hari.lapangan) {
      for (const [i, petak] of l.petak.entries()) {
        const { jam: j, jenis, harga, pesanan } = petak;
        const p = papan.ambil(l.id, j)!;
        const dipilih = pilihan?.lapanganId === l.id && j >= pilihan.mulai && j < pilihan.selesai;
        const mati = (x?: Petak) => !!x && ['lewat', 'tutup', 'libur'].includes(x.jenis);
        const kelas = {
          ramai: ramai(j),
          awal: !(pesanan && j > pesanan.jam_mulai) && (j === buka || ramai(j) !== ramai(j - 1) || mati(petak) !== mati(l.petak[i - 1])),
          akhir: j === tutup - 1,
          sambung: dipilih && j < pilihan.selesai - 1,
          lewat: mati(petak),
          dipesan: jenis === 'pesanan',
          terpilih: !!pesanan && pesanan.id === terbuka,
          menerus: !!pesanan && j < pesanan.jam_selesai - 1,
        };
        for (const [nama, ada] of Object.entries(kelas)) p.classList.toggle(nama, ada);
        delete p.dataset.induk;

        if (jenis === 'pesanan') isiPesanan(p, petak, l.nama, pesanan!.id === terbuka);
        else {
          const isi = papan.isi(p, jenis === 'kosong' ? ribu(harga!) : TULISAN[jenis], jenis === 'kosong');
          isi.classList.remove('sr', 'isian', 'belum');
          if (jenis === 'kosong') {
            isi.setAttribute('aria-pressed', String(dipilih));
            isi.setAttribute('aria-label', `${l.nama}, ${jam(j)}, kosong, ${rupiah(harga!)}${ramai(j) ? ', jam ramai' : ''}`);
          }
        }
        const tombol = p.firstElementChild as HTMLElement;
        if (tombol.tagName === 'BUTTON') Object.assign(tombol.dataset, { lapangan: l.id, jam: j });
        if (dipilih && j === pilihan.selesai - 1 && lanjut.parentElement !== p) p.append(lanjut);
      }
    }
    if (!pilihan) lanjut.remove();
    papan.tandaiRamai(buka, ramai);
  });
}

export function saatPapanDiketuk(ketuk: (lapangan: string, jam: number) => void, keForm: () => void) {
  lanjut.addEventListener('click', keForm);
  papan.saatDiketuk(ketuk);
}
