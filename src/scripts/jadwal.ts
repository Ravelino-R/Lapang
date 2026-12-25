import type { Jadwal } from '../lib/api';
import { jamRamai } from '../lib/jadwal.mjs';
import type { Pilihan } from '../lib/pilihan.mjs';
import { jam, ribu, rupiah } from '../lib/teks.mjs';
import { labelTanggal } from '../lib/waktu.mjs';
import { buatPapan } from './papan';
import { buat, el } from './tampilan';

const papan = buatPapan(el('jadwal'), 'Jam kosong tiap lapangan. Tombol panah berpindah antarjam.');
const lanjut = buat('button', 'lanjut', 'Lanjut pesan') as HTMLButtonElement;
lanjut.type = 'button';

export function gambarJadwal(data: Jadwal, pilihan: Pilihan | null) {
  const pesan = data.libur
    ? `GOR libur di ${labelTanggal(data.tanggal)}. Pilih tanggal lain.`
    : data.lapangan.length ? '' : 'Belum ada lapangan yang dibuka di GOR ini.';
  if (pesan) return papan.kosongkan(pesan);

  const ramai = data.lapangan.map(jamRamai);
  papan.gambar({ buka: data.jam_buka, tutup: data.jam_tutup, lapangan: data.lapangan }, () => {
    for (const [i, l] of data.lapangan.entries()) {
      for (const j of l.jam) {
        const p = papan.ambil(l.id, j.jam);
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

        const isi = papan.isi(p, j.keadaan === 'kosong' ? ribu(j.harga) : j.keadaan, j.keadaan === 'kosong');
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
    papan.tandaiRamai(data.jam_buka, (j) => ramai.some((r) => r.has(j)));
  });
}

export function saatJadwalDiketuk(ketuk: (lapanganId: string, jam: number) => void, bukaForm: () => void) {
  lanjut.addEventListener('click', bukaForm);
  papan.saatDiketuk(ketuk);
}
