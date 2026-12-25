import { GalatLapang, jadwal, lihatPesanan, pantau, pesan, type Jadwal, type Metode } from '../lib/api';
import { alasanLepas, bertumpuk, kunciPesanan, tandaPesanan, totalPilihan, type Kunci } from '../lib/jadwal.mjs';
import { ingat, periksa, sebabTerisi, setelahCek, type Hasil } from '../lib/terkirim.mjs';
import { ketuk, type Pilihan } from '../lib/pilihan.mjs';
import { jam, namaSah, pesanGalat, rapikanWa, rupiah } from '../lib/teks.mjs';
import { hariIni, labelTanggal, tambahHari } from '../lib/waktu.mjs';
import { url } from '../site';
import { muatUlangSaatKembali, pasangTombolDemo } from './demo';
import { gambarJadwal, saatJadwalDiketuk } from './jadwal';
import { buat, el, tampilkan, tampilkanMati, tandai, terlihat, ukurPanel } from './tampilan';
import { gambarDeret } from './tanggal';

const kode = location.hash.slice(1);
const form = el<HTMLFormElement>('form');
const nama = el<HTMLInputElement>('nama');
const wa = el<HTMLInputElement>('wa');

let pertama = hariIni(); // tanggal paling kiri
let hari = pertama;
let data: Jadwal | null = null; // jadwal terakhir yang berhasil dimuat, bisa milik tanggal sebelumnya
let pilihan: Pilihan | null = null;
let kunci: Kunci | null = null;
let ragu: Kunci[] = []; // terkirim tanpa balasan: bisa jadi sudah tercatat, atau baru tiba nanti
let tercatat: Kunci[] = []; // pesanan sendiri yang balasannya hilang, tetapi ternyata masuk
let mengirim = false;
let berakhir = false;
let urutan = 0;
let terpasang = 0;

const kabar = (teks: string) => (el('kabar').textContent = teks);
const metode = (): Metode => (data?.bayar_online ? (form.elements.namedItem('metode') as RadioNodeList).value as Metode : 'tempat');
const labelKirim = () => (metode() === 'online' ? 'Pesan dan bayar' : 'Kirim pesanan');
const tandaKini = (p: Pilihan) => tandaPesanan(hari, p, metode());

function sambungan(teks: string, bisaUlang = false) {
  el('sambungan').textContent = teks;
  if (!bisaUlang && document.activeElement === el('ulang')) el('kabar').focus({ preventScroll: true });
  el('ulang').hidden = !bisaUlang;
}

const gambarTanggal = () =>
  gambarDeret(el('tanggal'), Array.from({ length: 14 }, (_, i) => tambahHari(pertama, i)), hari);

function gambarCara() {
  el('cara').hidden = !data?.bayar_online;
  el('cara-bantuan').textContent = metode() === 'online' ? 'QR atau transfer bank. Simulasi, tanpa uang sungguhan.' : 'Bayar langsung di GOR saat datang.';
  if (!mengirim) el('kirim').textContent = labelKirim();
}

function gambarRingkas() {
  const dipilih = data && pilihan;
  const adaKosong = data?.tanggal !== hari || (!data.libur && data.lapangan.some((l) => l.jam.some((j) => j.keadaan === 'kosong')));
  if (dipilih) {
    const lapangan = data!.lapangan.find((l) => l.id === dipilih.lapanganId)!;
    el('r-jam').textContent = `${lapangan.nama}, ${jam(dipilih.mulai)}–${jam(dipilih.selesai)}`;
    el('r-rinci').textContent = labelTanggal(hari);
    el('r-total').textContent = rupiah(totalPilihan(data!, dipilih));
  } else {
    el('r-jam').textContent = adaKosong ? 'Pilih jam kosong' : 'Tidak ada jam kosong';
    el('r-rinci').textContent = adaKosong ? 'Ketuk jam berurutan, paling lama 4 jam.' : 'Pilih tanggal lain.';
    el('r-total').textContent = '';
  }
  el('pesan').hidden = !dipilih || !form.hidden;
}

function gambar() {
  gambarRingkas();
  gambarCara();
  if (!data) return;
  el('nama-gor').textContent = data.nama;
  el('info-gor').textContent = `Badminton, buka ${jam(data.jam_buka)} sampai ${jam(data.jam_tutup)}. Bayar ${data.bayar_online ? 'sekarang (simulasi) atau ' : ''}di tempat.`;
  document.title = `${data.nama} | Lapang`;
  el('wa-bantuan').textContent = data.bayar_online // hanya ada di GOR contoh
    ? 'Ini demo. Pembuat GOR contoh ini bisa melihat nama dan nomor Anda, jadi pakai nomor rekaan.'
    : 'Pengelola GOR memakai nomor ini bila perlu menghubungi Anda.';
  gambarJadwal(data, pilihan);
  const basi = data.tanggal !== hari;
  el('jadwal').classList.toggle('basi', basi);
  el('jadwal').inert = basi || mengirim;
  el('tanggal').inert = el('cara').inert = mengirim;
}

/** Melepas pilihan karena keadaannya berubah, bukan karena pemesan. Isian nama dan nomor dibiarkan. */
function lepas(alasan: string) {
  pilihan = null;
  kabar(alasan);
  gambar();
  const fokus = document.activeElement as HTMLElement | null;
  if (!fokus || fokus === document.body || !terlihat(fokus)) el('kabar').focus({ preventScroll: true });
}

function pindah(token: string) {
  mengirim = true; // halaman ini selesai; jangan menerima apa pun lagi
  location.href = `${url('pesanan/')}#${token}`;
}

/** null berarti tidak tercatat. */
async function statusPesanan({ token }: Kunci) {
  try {
    return (await lihatPesanan(token)).status;
  } catch (galat) {
    if (galat instanceof GalatLapang && galat.kode === 'PESANAN_TIDAK_ADA') return null;
    throw galat;
  }
}

/** Mencatat hasil periksa(), dan mengabarkan pesanan yang ternyata masuk. */
function terapkan(hasil: Hasil[]) {
  const sesudah = setelahCek({ ragu, tercatat }, hasil);
  ({ ragu, tercatat } = sesudah);
  for (const { token, tanda } of sesudah.masuk) {
    if (kunci?.token === token) kunci = null; // sudah selesai; jam yang sama nanti berarti pesanan baru
    const tautan = buat('a', '', `Lihat pesanan jam ${jam(+tanda.split('|')[2])}`) as HTMLAnchorElement;
    tautan.href = `${url('pesanan/')}#${token}`;
    if (!el('sebelumnya').textContent) el('sebelumnya').textContent = 'Pesanan Anda sebelumnya ternyata sudah masuk.';
    el('sebelumnya').append(' ', tautan);
  }
}

function akhiri() {
  berakhir = true;
  berhentiPantau();
  tampilkan('habis');
}

async function muat() {
  if (berakhir) return;
  const tanggal = hari;
  const nomor = ++urutan;
  const usang = () => tanggal !== hari || nomor < terpasang || mengirim || berakhir;
  const lambat = setTimeout(() => {
    if (!usang() && data && data.tanggal !== hari) sambungan(`Memuat jadwal ${labelTanggal(tanggal)}…`);
  }, 800);
  try {
    const baru = await jadwal(kode, tanggal);
    // Jam yang "terisi" bisa jadi pesanan sendiri yang balasannya tidak sampai. Baca `ragu` sesudah jadwal tiba:
    // siaran pesanan itu sering memulai pemuatan ini sebelum pengirimannya gagal.
    // Sesudah dibatalkan, jam pesanan sendiri bisa sungguh diambil orang lain, jadi yang tercatat ikut diperiksa.
    const milik = pilihan && alasanLepas(baru, pilihan, ...tercatat.map((k) => k.tanda)) === 'JAM_SENDIRI' ? tercatat : [];
    const cek = await periksa([...ragu, ...milik], statusPesanan);
    if (cek.gagal && !(cek.gagal instanceof GalatLapang)) throw cek.gagal;
    if (usang()) return;
    // Yang belum pasti hanya menahan jadwal ini bila jamnya sedang dipilih; selain itu cukup ditanyakan lagi nanti.
    const kini = pilihan && tandaKini(pilihan);
    if (kini && cek.belum.some((k) => bertumpuk(k.tanda, kini))) throw cek.gagal;
    terpasang = nomor;
    data = baru;
    sambungan('');
    const { masuk } = setelahCek({ ragu, tercatat }, cek.hasil);
    if (masuk.length === 1 && kini === masuk[0].tanda) return pindah(masuk[0].token);
    terapkan(cek.hasil);
    if (!cek.gagal && el('kabar').textContent === pesanGalat('JAM_RAGU')) kabar(masuk.length ? '' : pesanGalat('JAM_TERISI')); // sekarang sudah pasti
    const alasan = pilihan && alasanLepas(data, pilihan, ...tercatat.map((k) => k.tanda));
    if (alasan) lepas(pesanGalat(alasan));
    else gambar();
    tampilkan('utama');
  } catch (galat) {
    if (!(galat instanceof GalatLapang)) throw galat;
    if (usang()) return;
    if (galat.kode === 'GOR_TIDAK_ADA') return akhiri();
    const mati = galat.kode === 'LAYANAN_MATI';
    if (!data) return tampilkanMati(galat.kode);
    const sebab = mati ? 'Sambungan terputus.' : pesanGalat(galat.kode);
    sambungan(
      data.tanggal === hari
        ? `${sebab} Jadwal ini mungkin sudah berubah.`
        : `${sebab} Yang tampil masih jadwal ${labelTanggal(data.tanggal)}.`,
      true,
    );
  } finally {
    clearTimeout(lambat);
  }
}

function pilihTanggal(tanggal: string) {
  hari = tanggal;
  pilihan = null;
  form.hidden = true;
  kabar('');
  gambarTanggal();
  gambar();
  muat();
}

/** Halaman bisa terbuka melewati tengah malam di Jakarta. */
function gantiHari() {
  const kini = hariIni();
  if (kini === pertama || mengirim) return;
  pertama = kini;
  if (hari < kini) {
    const adaPilihan = pilihan;
    hari = kini;
    if (adaPilihan) lepas('Hari sudah berganti. Pilih jam lagi.');
  }
  gambarTanggal();
  gambar();
}

function segarkan() {
  if (document.hidden || berakhir) return;
  gantiHari();
  muat();
}

function bukaForm() {
  if (!pilihan) return;
  kunci = kunciPesanan([...ragu, kunci], tandaKini(pilihan), () => crypto.randomUUID());
  form.hidden = false;
  gambarRingkas();
  nama.focus();
}

function isianSah() {
  tandai(nama, namaSah(nama.value) ? '' : pesanGalat('NAMA_TIDAK_SAH'));
  tandai(wa, rapikanWa(wa.value) ? '' : pesanGalat('WA_TIDAK_SAH'));
  const salah = [nama, wa].find((i) => i.getAttribute('aria-invalid') === 'true');
  salah?.focus();
  return !salah;
}

const TIDAK_BISA_DIPESAN = ['JAM_TERISI', 'JAM_SENDIRI', 'JAM_RAGU', 'JAM_LEWAT', 'JAM_TIDAK_SAH', 'TANGGAL_TIDAK_SAH', 'LIBUR'];

function gagalKirim(kodeGalat: string) {
  if (kodeGalat === 'GOR_TIDAK_ADA') return akhiri();
  if (kodeGalat === 'RAGU') return kabar(`Belum bisa dipastikan apakah pesanan Anda sebelumnya sudah masuk, jadi pilihan yang sekarang belum dikirim. Tekan "${labelKirim()}" lagi.`);
  if (kodeGalat === 'LAYANAN_MATI') {
    ragu = ingat(ragu, kunci!);
    return kabar(`Belum ada balasan, jadi pesanan Anda mungkin sudah masuk. Tekan "${labelKirim()}" lagi. Itu aman, pesanannya tidak akan dobel.`);
  }
  if (TIDAK_BISA_DIPESAN.includes(kodeGalat)) {
    // Server memeriksa token lebih dulu, jadi token yang baru dikirim ini pasti belum tercatat.
    ragu = ragu.filter((k) => k.token !== kunci?.token);
    lepas(pesanGalat(kodeGalat === 'JAM_TIDAK_SAH' ? 'JAM_HILANG' : kodeGalat));
  } else if (kodeGalat === 'NAMA_TIDAK_SAH' || kodeGalat === 'WA_TIDAK_SAH') {
    const isian = kodeGalat === 'NAMA_TIDAK_SAH' ? nama : wa;
    tandai(isian, pesanGalat(kodeGalat));
    isian.focus();
  } else kabar(pesanGalat(kodeGalat));
}

async function kirim() {
  if (mengirim) return;
  if (!pilihan) return kabar('Pilih jam kosong dulu di jadwal.');
  if (!isianSah()) return;
  const tanda = tandaKini(pilihan);
  const isi = { lapangan: pilihan.lapanganId, tanggal: hari, mulai: pilihan.mulai, selesai: pilihan.selesai, nama: nama.value, wa: wa.value, metode: metode() };
  mengirim = true;
  kabar('');
  el('kirim').textContent = 'Mengirim…';
  el('kirim').setAttribute('aria-disabled', 'true');
  gambar();
  let kodeGalat = '';
  try {
    // Pesanan lain yang belum pasti diperiksa dulu, supaya tidak menjadi dua pesanan tanpa disadari.
    const { hasil, gagal } = await periksa(ragu.filter((k) => k.tanda !== tanda), statusPesanan);
    const masuk = hasil.filter((h) => h.status);
    terapkan(hasil);
    if (masuk.length) {
      const sama = masuk.some((h) => h.status === 'aktif' && bertumpuk(h.kunci.tanda, tanda)); // misalnya hanya cara bayarnya yang diganti
      kabar(sama ? pesanGalat('JAM_SENDIRI') : `Pilihan yang sekarang belum dikirim. Tekan "${labelKirim()}" lagi bila tetap ingin memesannya.`);
    } else if (gagal) {
      if (!(gagal instanceof GalatLapang)) throw gagal;
      kodeGalat = 'RAGU';
    } else {
      kunci = kunciPesanan([...ragu, kunci], tanda, () => crypto.randomUUID());
      await pesan(kode, kunci.token, isi);
      return pindah(kunci.token);
    }
  } catch (galat) {
    if (!(galat instanceof GalatLapang)) throw galat;
    kodeGalat = galat.kode;
    // Pengiriman sebelumnya bisa tiba terlambat dan mengisi jam ini, misalnya bila hanya cara bayarnya yang diganti.
    if (kodeGalat === 'JAM_TERISI') {
      const cek = await periksa([...ragu, ...tercatat].filter((k) => k.token !== kunci!.token && bertumpuk(k.tanda, tanda)), statusPesanan);
      terapkan(cek.hasil);
      kodeGalat = sebabTerisi(cek);
    }
  }
  mengirim = false;
  terpasang = ++urutan; // pemuatan yang dimulai sebelum atau selama mengirim membawa keadaan lama
  el('kirim').removeAttribute('aria-disabled');
  gambar();
  if (kodeGalat) gagalKirim(kodeGalat);
  muat(); // menggantikan pemuatan yang digugurkan tadi
}

saatJadwalDiketuk((lapanganId, j) => {
  const jamnya = data!.lapangan.find((l) => l.id === lapanganId)!.jam;
  pilihan = ketuk(pilihan, lapanganId, j, (n) => jamnya.some((x) => x.jam === n && x.keadaan === 'kosong'));
  if (!pilihan) form.hidden = true;
  kabar('');
  gambar();
}, bukaForm);

el('tanggal').addEventListener('click', (e) => {
  const { tanggal } = (e.target as HTMLElement).closest('button')?.dataset ?? {};
  if (tanggal && tanggal !== hari) pilihTanggal(tanggal);
});
el('pesan').addEventListener('click', bukaForm);
el('tutup').addEventListener('click', () => {
  form.hidden = true;
  gambarRingkas();
  if (pilihan) el('pesan').focus();
  else el('kabar').focus({ preventScroll: true });
});
el('cara').addEventListener('change', gambarCara);
form.addEventListener('submit', (e) => {
  e.preventDefault();
  kirim();
});
el('ulang').addEventListener('click', muat);
el('mati-ulang').addEventListener('click', async () => {
  if (berakhir) return tampilkan('habis');
  el('mati-ulang').textContent = 'Mencoba lagi…';
  await muat();
  el('mati-ulang').textContent = 'Coba lagi';
});

ukurPanel(el('panel'));
addEventListener('hashchange', () => location.reload());
muatUlangSaatKembali();
pasangTombolDemo();

let berhentiPantau = () => {};
if (kode) {
  gambarTanggal();
  try {
    berhentiPantau = pantau(kode, (tanggal) => {
      if (tanggal === null || tanggal === hari) muat();
    });
  } catch {} // tanpa layanan, muat() yang menampilkan kabarnya
  muat();
  setInterval(segarkan, 30_000);
  document.addEventListener('visibilitychange', segarkan);
  addEventListener('online', segarkan);
} else {
  el('habis').querySelector('h1')!.textContent = 'Tautannya tidak lengkap';
  el('habis-teks').textContent = 'Minta tautan jadwalnya lagi, atau buat GOR contoh sendiri.';
  tampilkan('habis');
}
