import { GalatLapang, gorSaya, jadwal, masuk, sesiMasuk } from '../lib/api';
import { pesanGalat } from '../lib/teks.mjs';
import { hariIni } from '../lib/waktu.mjs';
import { url } from '../site';
import { muatUlangSaatKembali, pasangTombolDemo } from './demo';
import { el, tampilkan, tandai } from './tampilan';

const form = el<HTMLFormElement>('form');
const email = el<HTMLInputElement>('email');
const sandi = el<HTMLInputElement>('sandi');
const kirim = el('kirim');
let mengirim = false;

const kabar = (teks: string) => (el('kabar').textContent = teks);
const kePemilik = () => location.replace(url('pemilik/'));

/**
 * Yang sudah masuk dengan email langsung ke halamannya, tetapi hanya bila GOR-nya sungguh bisa dibaca;
 * tanpa syarat itu kedua halaman bisa saling melempar. Pengunjung demo tetap di sini supaya bisa memakai email.
 */
async function periksaSesi() {
  try {
    const sesi = await sesiMasuk();
    if (!sesi) return;
    const gor = await gorSaya();
    if (!gor || mengirim) return;
    if (!sesi.anonim) return kePemilik();
    const habis = await jadwal(gor.kode, hariIni()).then(() => false, (g) => g.kode === 'GOR_TIDAK_ADA');
    el('demo-jalan').hidden = habis;
  } catch (galat) {
    if (!(galat instanceof GalatLapang)) throw galat; // selain itu formulirnya tetap bisa dipakai
  }
}

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  if (mengirim) return;
  kabar('');
  tandai(email, email.value.trim() ? '' : 'Isi email Anda.');
  tandai(sandi, sandi.value ? '' : 'Isi kata sandi Anda.');
  const salah = [email, sandi].find((i) => i.getAttribute('aria-invalid') === 'true');
  if (salah) return salah.focus();

  mengirim = true;
  kirim.textContent = 'Memeriksa…';
  kirim.setAttribute('aria-disabled', 'true');
  try {
    await masuk(email.value.trim(), sandi.value);
    return kePemilik();
  } catch (galat) {
    if (!(galat instanceof GalatLapang)) throw galat;
    // Galat lain, misalnya email belum dikonfirmasi, tidak dibedakan: itu memberi tahu bahwa emailnya terdaftar.
    const umum = galat.kode === 'LAYANAN_MATI' || galat.kode === 'TERLALU_SERING' ? galat.kode : 'MASUK_GAGAL';
    kabar(pesanGalat(umum));
    if (umum === 'MASUK_GAGAL') sandi.select();
  }
  mengirim = false;
  kirim.textContent = 'Masuk';
  kirim.removeAttribute('aria-disabled');
});

el('mati-ulang').addEventListener('click', () => tampilkan('utama'));
pasangTombolDemo();
muatUlangSaatKembali();
periksaSesi();
