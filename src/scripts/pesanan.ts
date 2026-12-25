import { GalatLapang, batalkanPesanan, lihatPesanan, pantau, type Pesanan } from '../lib/api';
import { UUID, keadaanPesanan } from '../lib/bayar.mjs';
import { jam, pesanGalat, rupiah } from '../lib/teks.mjs';
import { labelTanggal } from '../lib/waktu.mjs';
import { url } from '../site';
import { muatUlangSaatKembali } from './demo';
import { ingatPesanan } from './kembali';
import { gambarQr } from './qr';
import { pasangMundur, pasangSegar } from './segar';
import { el, salin, tampilkan, tampilkanMati, terlihat, tulis } from './tampilan';

type Keadaan = ReturnType<typeof keadaanPesanan>;

const JUDUL: Record<Keadaan, string> = {
  menunggu: 'Menunggu pembayaran',
  lunas: 'Pembayaran diterima',
  habis: 'Waktu bayar habis',
  batal: 'Pesanan dibatalkan',
  tempat: 'Pesanan Anda tercatat',
};

let token = '';
let data: Pesanan | null = null; // pesanan terakhir untuk token ini
let keadaan: Keadaan | null = null;
let basi = false; // kabar yang tampil gugur setelah pembaruan berikutnya berhasil
let urutan = 0;
let terpasang = 0; // balasan yang lebih lama dari ini dilewatkan
let membatalkan = false;
let dipantau = '';
let berhentiPantau = () => {};

const kabar = (teks: string) => (el('kabar').textContent = teks);

const mundur = pasangMundur(() => muat());

function pantauGor(kode: string) {
  if (kode === dipantau) return;
  berhentiPantau();
  dipantau = kode;
  berhentiPantau = pantau(kode, (tanggal) => {
    if (data && (tanggal === null || tanggal === data.tanggal)) muat();
  });
}

function gambarTagihan({ kode_bayar }: Pesanan) {
  const alamat = `${url('bayar/')}#${kode_bayar}`;
  if (el<HTMLAnchorElement>('ke-dompet').getAttribute('href') === alamat) return;
  for (const id of ['ke-dompet', 'ke-transfer']) el<HTMLAnchorElement>(id).href = alamat;
  el('qr').replaceChildren(gambarQr(new URL(alamat, location.href).href));
}

function gambar(p: Pesanan) {
  const baru = keadaanPesanan(p);
  const berubah = keadaan !== null && keadaan !== baru;
  const fokus = document.activeElement as HTMLElement; // sebelum ada yang disembunyikan
  data = p;
  keadaan = baru;
  const batal = p.status === 'batal';
  const menunggu = baru === 'menunggu';
  tulis({
    judul: JUDUL[baru],
    'p-kode': p.kode,
    'p-gor': p.gor,
    'p-lapangan': p.lapangan,
    'p-tanggal': labelTanggal(p.tanggal),
    'p-jam': `${jam(p.mulai)}–${jam(p.selesai)}`,
    'p-nama': p.nama,
    'p-status': baru === 'habis' ? 'Batal, waktu bayar habis' : batal ? 'Dibatalkan' : p.lunas ? 'Lunas' : 'Belum dibayar',
    'p-total': rupiah(p.total),
    'p-bayar': batal || p.lunas ? '' : menunggu ? 'Bayar online, simulasi' : 'Bayar di tempat',
    't-total': rupiah(p.total),
    't-jumlah': rupiah(p.total),
    'l-total': rupiah(p.total),
  });
  el('karpet').classList.toggle('batal', batal);
  for (const id of ['ke-jadwal', 'pesan-lagi']) el<HTMLAnchorElement>(id).href = `${url('gor/')}#${p.gor_kode}`;
  if (menunggu) gambarTagihan(p);
  mundur(menunggu ? p.sisa_detik : null);
  el('tagihan').hidden = !menunggu;
  el('diterima').hidden = baru !== 'lunas';
  el('lepas').hidden = baru !== 'habis';
  el('ke-jadwal').hidden = baru === 'habis';
  // Sesudah lunas, langkah berikutnya biasanya kembali, jadi tombol itu yang pertama.
  el('ke-jadwal').className = baru === 'lunas' ? 'utama gelap' : 'kecil';
  el('salin').className = baru === 'lunas' ? 'kecil' : 'utama gelap';
  if (baru === 'lunas' && el('ke-jadwal').previousElementSibling) el('aksi').prepend(el('ke-jadwal'));
  el('batal').hidden = !p.bisa_batal;
  if (!p.bisa_batal) tanya(false);
  el('rinci').hidden = false;
  el('utama').removeAttribute('aria-busy');
  tampilkan('utama');
  if (berubah) {
    el('suara').textContent = `${JUDUL[baru]}.`;
    el('judul').scrollIntoView({ block: 'nearest' });
    if (baru === 'tempat' && p.lunas) kabar('Pemilik GOR sudah menandai pesanan ini lunas. Tidak perlu membayar online lagi.');
  }
  // Hanya fokus yang hilang karena isinya disembunyikan yang dipindah.
  if (fokus !== document.body && !terlihat(fokus)) el('judul').focus();
  pantauGor(p.gor_kode);
}

function tanya(buka: boolean) {
  el('yakin').hidden = !buka;
  el('batal').setAttribute('aria-expanded', String(buka));
}

async function muat() {
  const ini = token;
  const nomor = ++urutan;
  const usang = () => ini !== token || nomor < terpasang || membatalkan;
  if (!UUID.test(ini)) return tampilkan('kosong');
  try {
    const p = await lihatPesanan(ini);
    if (usang()) return;
    terpasang = nomor;
    if (basi) kabar('');
    basi = false;
    gambar(p);
  } catch (galat) {
    if (!(galat instanceof GalatLapang)) throw galat;
    if (usang()) return;
    if (galat.kode === 'PESANAN_TIDAK_ADA') return tutup();
    if (!data) return tampilkanMati(galat.kode);
    if (!basi) kabar('Rincian belum bisa diperbarui. Periksa internet Anda.');
    basi = true;
  }
}

/** Pesanannya sudah tidak ada, misalnya ikut terhapus bersama GOR contohnya. */
function tutup() {
  data = null;
  mundur(null);
  tampilkan('kosong');
}

function buka() {
  token = location.hash.slice(1);
  data = keadaan = null;
  terpasang = ++urutan;
  basi = false;
  mundur(null);
  el('suara').textContent = '';
  el('judul').textContent = 'Memuat pesanan…';
  el('rinci').hidden = true;
  el('tautan').hidden = true;
  kabar('');
  tanya(false);
  tampilkan('utama');
  muat();
}

el('salin').addEventListener('click', async () => kabar(await salin(location.href, el<HTMLInputElement>('tautan'))));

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
  terpasang = ++urutan; // pemuatan yang dimulai sebelum atau selama pembatalan membawa keadaan lama
  el('ya').textContent = 'Membatalkan…';
  try {
    const p = await batalkanPesanan(ini);
    terpasang = ++urutan;
    if (ini !== token) return;
    gambar(p);
    basi = false;
    kabar(keadaan === 'batal' ? 'Pesanan dibatalkan. Jamnya kosong lagi.' : '');
    el('judul').focus();
  } catch (galat) {
    terpasang = ++urutan;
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
for (const id of ['ke-dompet', 'ke-transfer']) el(id).addEventListener('click', () => ingatPesanan(data!.kode_bayar!, token));
pasangSegar(muat, () => !!data, () => keadaan === 'menunggu');
muatUlangSaatKembali();
buka();
