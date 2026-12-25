import { GalatLapang, bayarSimulasi, lihatBayar, type Bayar } from '../lib/api';
import { kirimSelamaTetap, UUID } from '../lib/bayar.mjs';
import { jam, pesanGalat, rupiah } from '../lib/teks.mjs';
import { labelTanggal } from '../lib/waktu.mjs';
import { url } from '../site';
import { muatUlangSaatKembali } from './demo';
import { pesananAsal } from './kembali';
import { pasangMundur, pasangSegar } from './segar';
import { el, tampilkan, tampilkanMati, terlihat, tulis } from './tampilan';

type Keadaan = Bayar['keadaan'] | 'berhasil' | 'BAYAR_TIDAK_ADA' | 'GOR_TIDAK_ADA' | 'BAYAR_ONLINE_TIDAK_ADA';

const TULISAN: Record<Keadaan, [judul: string, teks: string]> = {
  menunggu: ['Bayar sewa lapangan', ''],
  berhasil: ['Pembayaran berhasil', 'Pesanannya sudah lunas. Rinciannya ada di layar pesanan.'],
  lunas: ['Tagihan ini sudah lunas', 'Tidak perlu dibayar lagi. Rinciannya ada di layar pesanan.'],
  habis: ['Waktu bayar habis', 'Pesanannya batal dan jamnya dilepas. Pesan lagi dari layar pesanan bila jamnya masih kosong.'],
  batal: ['Pesanan ini dibatalkan', 'Tidak ada yang perlu dibayar. Pesan lagi dari layar pesanan bila masih ingin main.'],
  BAYAR_TIDAK_ADA: ['Kode bayar tidak berlaku', 'Pindai lagi QR di halaman pesanan. Kode juga berhenti berlaku bila pesanannya sudah dibayar di tempat, atau GOR contohnya sudah terhapus.'],
  GOR_TIDAK_ADA: ['GOR ini sudah berakhir', 'GOR contoh hanya berlaku 24 jam, jadi tagihannya tidak bisa dibayar lagi.'],
  BAYAR_ONLINE_TIDAK_ADA: ['Tagihan ini tidak bisa dibayar', 'GOR ini sekarang hanya menerima bayar di tempat. Pesan lagi dari layar pesanan dengan cara itu.'],
};

let kode = '';
let data: Bayar | null = null; // tagihan terakhir untuk kode ini
let keadaan: Keadaan | null = null;
let berakhir = false; // ditolak karena GOR-nya; tagihannya sendiri masih terbaca sebagai menunggu
let membayar = false;
let mencoba = false; // pernah menekan Bayar, jadi lunas berarti berhasil
let basi = false; // kabar yang tampil gugur setelah pembaruan berikutnya berhasil
let urutan = 0;
let terpasang = 0;

const kodeAlamat = () => location.hash.slice(1);
const kabar = (teks: string) => (el('kabar').textContent = teks);
const mundur = pasangMundur(() => muat());

function terima(baru: Bayar) {
  data = baru;
  mundur(baru.keadaan === 'menunggu' ? baru.sisa_detik : null);
  gambar(baru.keadaan);
}

function gambar(baru: Keadaan) {
  if (baru === 'lunas' && mencoba) baru = 'berhasil';
  const berubah = keadaan !== null && keadaan !== baru;
  const fokus = document.activeElement as HTMLElement; // sebelum ada yang disembunyikan
  keadaan = baru;
  const [judul, teks] = TULISAN[baru];
  const menunggu = baru === 'menunggu';
  document.title = `${judul} | Dompet Main-main`;
  el('judul').textContent = judul;
  el('teks').textContent = teks;
  el('utama').dataset.keadaan = baru;
  el('sisa').hidden = el('bayar').hidden = !menunggu;
  if (!menunggu) mundur(null);
  el('kembali').className = menunggu ? 'kecil' : 'utama';
  if (!menunggu) el('kembali').hidden = false;
  el('bon').hidden = !data;
  if (data) {
    tulis({
      'b-total': rupiah(data.total),
      'b-gor': data.gor,
      'b-lapangan': data.lapangan,
      'b-tanggal': labelTanggal(data.tanggal),
      'b-jam': `${jam(data.mulai)}–${jam(data.selesai)}`,
    });
    if (!membayar) el('bayar').textContent = `Bayar ${rupiah(data.total)}`;
  }
  el('utama').removeAttribute('aria-busy');
  tampilkan('utama');
  if (!berubah) return;
  kabar('');
  el('suara').textContent = judul;
  if (fokus !== document.body && !terlihat(fokus)) el('judul').focus();
}

/** Keadaan yang diketahui dari penolakan server. null bila tidak mengubah tagihannya. */
function dariGalat(kodeGalat: string): Keadaan | null {
  if (kodeGalat === 'BAYAR_HABIS') return 'habis';
  if (kodeGalat === 'BAYAR_BATAL') return 'batal';
  if (kodeGalat === 'BAYAR_TIDAK_ADA') {
    data = null;
    return kodeGalat;
  }
  if (kodeGalat !== 'GOR_TIDAK_ADA' && kodeGalat !== 'BAYAR_ONLINE_TIDAK_ADA') return null;
  berakhir = true;
  return kodeGalat;
}

async function muat() {
  const ini = kode;
  const nomor = ++urutan;
  const usang = () => ini !== kode || nomor < terpasang || membayar || berakhir;
  if (!UUID.test(ini)) return gambar('BAYAR_TIDAK_ADA');
  try {
    const baru = await lihatBayar(ini);
    if (usang()) return;
    terpasang = nomor;
    if (basi) kabar('');
    basi = false;
    terima(baru);
  } catch (galat) {
    if (!(galat instanceof GalatLapang)) throw galat;
    if (usang()) return;
    const ditolak = dariGalat(galat.kode);
    if (ditolak) return gambar(ditolak);
    if (!data) return tampilkanMati(galat.kode);
    if (!basi) kabar('Tagihan belum bisa diperbarui. Periksa internet Anda.');
    basi = true;
  }
}

async function bayar() {
  if (membayar || !data) return;
  membayar = mencoba = true;
  kabar('');
  el('bayar').textContent = 'Membayar…';
  el('bayar').setAttribute('aria-disabled', 'true');
  const balasan = await kirimSelamaTetap(kode, kodeAlamat, bayarSimulasi);
  membayar = false;
  terpasang = ++urutan; // pemuatan yang dimulai sebelum pembayaran membawa keadaan lama
  el('bayar').removeAttribute('aria-disabled');
  if (!balasan) return buka();
  if (balasan.hasil) return terima(balasan.hasil);
  if (!(balasan.galat instanceof GalatLapang)) {
    gambar('menunggu'); // tombolnya kembali bertuliskan "Bayar"
    throw balasan.galat;
  }
  const kodeGalat = balasan.galat.kode;
  const baru = dariGalat(kodeGalat);
  gambar(baru ?? 'menunggu');
  if (baru) return;
  basi = kodeGalat === 'LAYANAN_MATI';
  kabar(basi ? `Belum ada balasan, jadi belum pasti terbayar. Tekan "Bayar" lagi. Itu aman, tidak akan terbayar dua kali.` : pesanGalat(kodeGalat));
}

function buka() {
  if (membayar) return; // bayar() membuka kode yang baru sesudah selesai
  kode = kodeAlamat();
  data = keadaan = null;
  berakhir = mencoba = basi = false;
  terpasang = ++urutan;
  mundur(null);
  kabar('');
  el('suara').textContent = '';
  el('judul').textContent = 'Memuat tagihan…';
  el('teks').textContent = '';
  for (const id of ['bon', 'sisa', 'bayar']) el(id).hidden = true;
  el('utama').dataset.keadaan = '';
  const asal = pesananAsal(kode);
  // HP yang memindai QR tidak mengenal pesanannya, jadi baru sesudah selesai diberi jalan ke beranda.
  el('kembali').hidden = !asal;
  el('kembali').textContent = asal ? 'Kembali ke pesanan' : 'Kembali ke beranda';
  el<HTMLAnchorElement>('kembali').href = asal ? `${url('pesanan/')}#${asal}` : url();
  tampilkan('utama');
  muat();
}

el('bayar').addEventListener('click', bayar);
el('mati-ulang').addEventListener('click', buka);
addEventListener('hashchange', buka);
pasangSegar(muat, () => !!data && !berakhir, () => keadaan === 'menunggu');
muatUlangSaatKembali();
buka();
