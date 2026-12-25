import { GalatLapang, gorSaya, keluar, pantau, sesiMasuk, type Gor } from '../lib/api';
import { pesanGalat } from '../lib/teks.mjs';
import { sisaDemo } from '../lib/waktu.mjs';
import { url } from '../site';
import { muatUlangSaatKembali, pasangTombolDemo } from './demo';
import { pasangAtur } from './pemilik-atur';
import { pasangJadwal } from './pemilik-jadwal';
import { pasangRingkasan } from './pemilik-ringkasan';
import { pasangTab } from './tab';
import { el, salin, tampilkan, tampilkanMati, tanyakan } from './tampilan';

/** Yang dipakai bersama oleh ketiga tab. */
export type Induk = {
  muat(): Promise<void>;
  /** Pemuatan yang dimulai sebelum perubahan ini membawa keadaan lama; jangan dipakai. */
  gugurkan(): void;
  /** Kode galat untuk ditampilkan, atau null bila halamannya sudah berpindah karena galat itu. */
  tolak(galat: unknown): string | null;
};

let gor: Gor | null = null;
let anonim = false;
let selesai = false; // demonya habis, atau halaman ini sedang ditinggalkan
let urutan = 0;
let terpasang = 0;
let berhentiPantau = () => {};

function putus(teks: string) {
  for (const p of document.querySelectorAll<HTMLElement>('[data-putus]')) {
    const tombol = p.querySelector('button')!;
    if (!teks && document.activeElement === tombol) el('nama-gor').focus({ preventScroll: true });
    const kabar = p.querySelector('p')!;
    if (kabar.textContent !== teks) kabar.textContent = teks; // teks yang sama jangan dibacakan ulang
    tombol.hidden = !teks;
  }
}

function tinggalkan(alamat: string) {
  selesai = true;
  berhentiPantau();
  location.replace(url(alamat));
}

function akhiri() {
  selesai = true;
  berhentiPantau();
  for (const id of ['keluar', 'keluar-yakin']) el(id).hidden = true; // tampilan ini punya tombol keluar sendiri
  el('sisa').textContent = '';
  tampilkan('habis');
}

function tanpaGor() {
  el('habis').querySelector('h1')!.textContent = 'Belum ada GOR di sini';
  el('habis-teks').textContent = anonim
    ? 'Buat GOR contoh untuk mencoba sisi pemilik. Demonya berlaku 24 jam.'
    : 'Akun ini belum punya GOR. Hubungi pengelola Lapang, atau keluar lalu coba demo.';
  el('habis').querySelector<HTMLElement>('[data-demo]')!.hidden = !anonim;
  akhiri();
}

// 42501 = tidak punya izin membaca tabel, PGRST30x = sesi ditolak.
const tanpaAkses = (kode: string) => kode === '42501' || kode === 'BUKAN_PEMILIK' || kode.startsWith('PGRST30');

function tolak(galat: unknown) {
  if (!(galat instanceof GalatLapang)) throw galat;
  if (selesai) return null;
  if (tanpaAkses(galat.kode)) return tinggalkan('masuk/'), null;
  if (galat.kode === 'GOR_TIDAK_ADA') return akhiri(), null;
  return galat.kode;
}

function gambarSisa() {
  if (!gor || selesai) return;
  // Hanya tulisan: jam perangkat bisa salah, jadi yang mengakhiri demo adalah server (GOR_TIDAK_ADA dari jadwal()).
  const sisa = sisaDemo(gor.kedaluwarsa);
  el('sisa').textContent = sisa ? `Sisa demo ${sisa}` : '';
}

const tautanPemesan = () => new URL(`${url('gor/')}#${gor!.kode}`, location.href).href;

function gambarKepala(g: Gor) {
  el('nama-gor').textContent = g.nama;
  document.title = `${g.nama}, pemilik | Lapang`;
  el<HTMLAnchorElement>('buka-gor').href = tautanPemesan();
  gambarSisa();
}

const muat: Induk['muat'] = async () => {
  if (selesai) return;
  const nomor = ++urutan;
  const usang = () => selesai || nomor < terpasang;
  try {
    const baru = await gorSaya();
    if (usang()) return;
    if (!baru) return tanpaGor();
    if (gor && baru.kode !== gor.kode) return location.reload(); // demo baru dibuat di tab lain
    if (!gor) {
      gor = baru;
      try {
        berhentiPantau = pantau(baru.kode, () => {
          muat();
          ringkasan.muatBilaTampil();
        });
      } catch {} // tanpa layanan, pemuatan di bawah yang menampilkan kabarnya
    }
    const hari = await jadwal.ambil(baru);
    const pertama = !jadwal.tampil();
    if (usang() || !jadwal.terima(hari)) return;
    terpasang = nomor;
    gor = baru;
    gambarKepala(baru);
    atur.terima(baru);
    putus('');
    tampilkan('utama');
    if (pertama) ringkasan.muatBilaTampil();
  } catch (galat) {
    if (usang()) return;
    const kode = tolak(galat);
    if (!kode) return;
    if (!jadwal.tampil()) return tampilkanMati(kode);
    putus(`${kode === 'LAYANAN_MATI' ? 'Sambungan terputus.' : pesanGalat(kode)} Yang tampil adalah data terakhir.`);
    jadwal.gagalMuat();
  }
};

const induk: Induk = { muat, tolak, gugurkan: () => void (terpasang = ++urutan) };
const jadwal = pasangJadwal(induk);
const atur = pasangAtur(induk);
const ringkasan = pasangRingkasan(induk);

function segarkan() {
  if (document.hidden || selesai) return;
  if (!gor) return void mulai();
  jadwal.gantiHari();
  ringkasan.gantiHari();
  muat();
  ringkasan.muatBilaTampil();
}

async function mulai() {
  try {
    const sesi = await sesiMasuk();
    if (!sesi) return tinggalkan('masuk/');
    anonim = sesi.anonim;
    el('keluar').hidden = false;
  } catch (galat) {
    const kode = tolak(galat);
    if (kode) tampilkanMati(kode);
    return;
  }
  await muat();
}

async function keluarSekarang() {
  selesai = true;
  berhentiPantau();
  // Nama dan nomor pemesan jangan tertinggal di layar selama menunggu server.
  for (const id of ['keluar', 'keluar-yakin']) el(id).hidden = true;
  el('sisa').textContent = '';
  document.title = 'Keluar | Lapang';
  tampilkan('pergi');
  // Sesi di perangkat ini terhapus lebih dulu, jadi tetap keluar walau server tidak menjawab.
  await keluar().catch(() => {});
  location.replace(url());
}

el('keluar').addEventListener('click', async () => {
  if (selesai) return;
  if (anonim) {
    const ya = await tanyakan(el('keluar-yakin'), 'Demo ini tidak bisa dibuka lagi setelah keluar, karena tidak punya email dan kata sandi. Tetap keluar?');
    if (!ya) return el('keluar').focus();
  }
  keluarSekarang();
});
el('habis-keluar').addEventListener('click', keluarSekarang);

let hapusKabarSalin: ReturnType<typeof setTimeout>;
el('salin').addEventListener('click', async () => {
  clearTimeout(hapusKabarSalin);
  el('salin-kabar').textContent = await salin(tautanPemesan(), el<HTMLInputElement>('tautan'));
  if (el('tautan').hidden) hapusKabarSalin = setTimeout(() => (el('salin-kabar').textContent = ''), 5000);
});

for (const b of document.querySelectorAll('[data-putus] button')) b.addEventListener('click', () => muat());
el('mati-ulang').addEventListener('click', async () => {
  el('mati-ulang').textContent = 'Mencoba lagi…';
  await mulai();
  el('mati-ulang').textContent = 'Coba lagi';
});

pasangTab(el('tab'), (id) => {
  el('utama').dataset.tab = id;
  if (jadwal.tampil()) ringkasan.muatBilaTampil();
});
pasangTombolDemo();
muatUlangSaatKembali();
addEventListener('hashchange', () => location.reload());
document.addEventListener('visibilitychange', segarkan);
addEventListener('online', segarkan);
setInterval(segarkan, 30_000);
setInterval(gambarSisa, 30_000);
mulai();
