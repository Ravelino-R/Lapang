import { GalatLapang, batalkanPesanan, lihatPesanan, type Pesanan } from '../lib/api';
import { jam, pesanGalat, rupiah } from '../lib/teks.mjs';
import { labelTanggal } from '../lib/waktu.mjs';
import { url } from '../site';
import { muatUlangSaatKembali } from './demo';
import { el, tampilkan, tampilkanMati } from './tampilan';

let token = '';
let tampil = false; // pesanan untuk token ini sudah tampil
let basi = false; // kabar yang tampil gugur setelah pembaruan berikutnya berhasil
let urutan = 0; // hanya pemuatan terbaru yang dipakai
let membatalkan = false;

const kabar = (teks: string) => (el('kabar').textContent = teks);

function gambar(p: Pesanan) {
  const batal = p.status === 'batal';
  const isi = {
    judul: batal ? 'Pesanan dibatalkan' : 'Pesanan Anda tercatat',
    'p-kode': p.kode,
    'p-gor': p.gor,
    'p-lapangan': p.lapangan,
    'p-tanggal': labelTanggal(p.tanggal),
    'p-jam': `${jam(p.mulai)}–${jam(p.selesai)}`,
    'p-nama': p.nama,
    'p-status': batal ? 'Dibatalkan' : p.lunas ? 'Lunas' : 'Belum dibayar',
    'p-total': rupiah(p.total),
    'p-bayar': batal || p.lunas ? '' : 'Bayar di tempat',
  };
  for (const [id, teks] of Object.entries(isi)) el(id).textContent = teks;
  el('karpet').classList.toggle('batal', batal);
  el<HTMLAnchorElement>('ke-jadwal').href = `${url('gor/')}#${p.gor_kode}`;
  el('batal').hidden = !p.bisa_batal;
  if (!p.bisa_batal) {
    const fokus = [el('batal'), ...el('yakin').querySelectorAll('button')].includes(document.activeElement as HTMLElement);
    tanya(false);
    if (fokus) el('judul').focus();
  }
  el('rinci').hidden = false;
  el('utama').removeAttribute('aria-busy');
  tampil = true;
  tampilkan('utama');
}

function tanya(buka: boolean) {
  el('yakin').hidden = !buka;
  el('batal').setAttribute('aria-expanded', String(buka));
}

async function muat() {
  const ini = token;
  const nomor = ++urutan;
  const usang = () => ini !== token || nomor !== urutan || membatalkan;
  // Alamat yang terpotong tidak perlu ditanyakan ke server.
  if (!/^[\da-f]{8}(-[\da-f]{4}){3}-[\da-f]{12}$/i.test(ini)) return tampilkan('kosong');
  try {
    const p = await lihatPesanan(ini);
    if (usang()) return;
    if (basi) kabar('');
    basi = false;
    gambar(p);
  } catch (galat) {
    if (!(galat instanceof GalatLapang)) throw galat;
    if (usang()) return;
    if (galat.kode === 'PESANAN_TIDAK_ADA') return tampilkan('kosong');
    if (tampil) {
      basi = true;
      kabar('Rincian belum bisa diperbarui. Periksa internet Anda.');
      return;
    }
    tampilkanMati(galat.kode);
  }
}

function buka() {
  token = location.hash.slice(1);
  tampil = false;
  el('judul').textContent = 'Memuat pesanan…';
  el('rinci').hidden = true;
  el('tautan').hidden = true;
  kabar('');
  tanya(false);
  tampilkan('utama');
  muat();
}

el('salin').addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText(location.href);
    kabar('Tautan tersalin.');
  } catch {
    const tautan = el<HTMLInputElement>('tautan');
    tautan.hidden = false;
    tautan.value = location.href;
    tautan.select();
    kabar('Tautan belum tersalin. Salin sendiri dari kotak di bawah.');
  }
});

el('batal').addEventListener('click', () => {
  const buka = el('yakin').hidden;
  tanya(buka);
  if (buka) el('tidak').focus();
});

el('tidak').addEventListener('click', () => {
  if (membatalkan) return;
  tanya(false);
  el('batal').focus();
});

el('ya').addEventListener('click', async () => {
  if (membatalkan) return;
  const ini = token;
  membatalkan = true;
  urutan++; // pemuatan yang dimulai sebelum atau selama pembatalan membawa keadaan lama
  el('ya').textContent = 'Membatalkan…';
  try {
    const p = await batalkanPesanan(ini);
    urutan++;
    if (ini !== token) return;
    gambar(p);
    basi = false;
    kabar('Pesanan dibatalkan. Jamnya kosong lagi.');
    el('judul').focus();
  } catch (galat) {
    urutan++;
    if (!(galat instanceof GalatLapang)) throw galat;
    if (ini !== token) return;
    basi = galat.kode === 'LAYANAN_MATI';
    kabar(
      galat.kode === 'LAYANAN_MATI'
        ? 'Belum ada balasan, jadi belum pasti dibatalkan. Tekan "Ya, batalkan" lagi, itu aman.'
        : pesanGalat(galat.kode),
    );
    if (galat.kode !== 'LAYANAN_MATI') muat();
  } finally {
    membatalkan = false;
    el('ya').textContent = 'Ya, batalkan';
    if (ini !== token) muat();
  }
});

el('mati-ulang').addEventListener('click', buka);
addEventListener('hashchange', buka);
document.addEventListener('visibilitychange', () => {
  if (!document.hidden && tampil) muat();
});
muatUlangSaatKembali();
buka();
