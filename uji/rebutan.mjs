// Uji rebutan ke proyek Supabase sungguhan: npm run uji:rebutan
// Setiap kali dijalankan memakai satu login anonim (batasnya 30 per jam per alamat IP).
import { createClient } from '@supabase/supabase-js';
import { hariIni, tambahHari } from '../src/lib/waktu.mjs';

const url = process.env.PUBLIC_SUPABASE_URL?.trim();
const kunci = process.env.PUBLIC_SUPABASE_KEY?.trim();

function kunciRahasia(k) {
  if (k.startsWith('sb_secret_')) return true;
  try {
    return JSON.parse(Buffer.from(k.split('.')[1], 'base64url')).role === 'service_role';
  } catch {
    return false;
  }
}

const jeda = (ms) => new Promise((selesai) => setTimeout(selesai, ms));
const klienBaru = () => createClient(url, kunci, { auth: { persistSession: false, autoRefreshToken: false } });
const kali = (n, buat) => Promise.all(Array.from({ length: n }, (_, i) => buat(i)));

let gagal = false;
function lapor(lulus, teks) {
  if (!lulus) gagal = true;
  console.log(`${lulus ? 'LULUS' : 'GAGAL'}  ${teks}`);
}

async function wajib(langkah, permintaan) {
  const { data, error } = await permintaan;
  if (error) throw new Error(`${langkah}: ${error.message}`);
  return data;
}

async function uji(pemilik, tamu) {
  await wajib('Login anonim', pemilik.auth.signInAnonymously());

  const demo = await kali(5, () => pemilik.rpc('buat_demo'));
  const galatDemo = demo.find((d) => d.error)?.error.message;
  const kodeDemo = new Set(demo.filter((d) => !d.error).map((d) => d.data));
  lapor(!galatDemo && kodeDemo.size === 1, `5 buat_demo bersamaan: ${kodeDemo.size} kode${galatDemo ? `, galat: ${galatDemo}` : ''}`);
  const [kode] = kodeDemo;
  if (!kode) return;

  const tabel = await tamu.from('pesanan').select('id').limit(1);
  lapor(tabel.error?.code === '42501', `Pengunjung membaca tabel pesanan: ${tabel.error?.message ?? 'BISA DIBACA'}`);

  const besok = tambahHari(hariIni(), 1);
  const jadwal = await wajib('Jadwal', tamu.rpc('jadwal', { p_kode: kode, p_tanggal: besok }));
  const lapangan = jadwal.lapangan[0];
  const [jamRebutan, jamUlang, ...jamBayar] = lapangan.jam.filter((j) => j.keadaan === 'kosong').map((j) => j.jam);
  const pesan = (klien, token, jam, nama, metode) =>
    klien.rpc('pesan', {
      p_kode: kode, p_token: token, p_lapangan: lapangan.id, p_tanggal: besok,
      p_mulai: jam, p_selesai: jam + 1, p_nama: nama, p_wa: '0812 0000 0000', p_metode: metode,
    });
  const jumlahDiJam = async (jam) =>
    (await wajib('Hitung pesanan', pemilik.from('pesanan').select('id')
      .match({ lapangan_id: lapangan.id, tanggal: besok, jam_mulai: jam, status: 'aktif' }))).length;

  let saatSiaran = () => {};
  await new Promise((tersambung, tolak) => {
    const batas = setTimeout(() => tolak(new Error('Siaran: tidak tersambung dalam 10 detik')), 10_000);
    tamu.channel(`gor:${kode}`)
      .on('broadcast', { event: 'berubah' }, ({ payload }) => saatSiaran(payload?.tanggal))
      .subscribe((status) => {
        if (status !== 'SUBSCRIBED') return;
        clearTimeout(batas);
        tersambung();
      });
  });
  // Siaran dari pesanan contoh yang baru dibuat bisa datang terlambat; biarkan lewat dulu.
  await jeda(2000);

  const siaran = new Promise((terima) => {
    saatSiaran = (tanggal) => tanggal === besok && terima(true);
  });
  const hasil = await kali(10, (i) => pesan(klienBaru(), crypto.randomUUID(), jamRebutan, `Pemesan ${i + 1}`));
  const diterima = await Promise.race([siaran, jeda(5000).then(() => false)]);
  const berhasil = hasil.filter((h) => !h.error).length;
  const ditolak = hasil.filter((h) => h.error?.message === 'JAM_TERISI').length;
  const lain = [...new Set(hasil.map((h) => h.error?.message).filter((m) => m && m !== 'JAM_TERISI'))];
  const tercatat = await jumlahDiJam(jamRebutan);
  lapor(
    berhasil === 1 && ditolak === 9 && diterima && tercatat === 1,
    `${berhasil} berhasil, ${ditolak} ditolak, siaran ${diterima ? 'diterima' : 'tidak diterima dalam 5 detik'}` +
      (tercatat === 1 ? '' : `, ${tercatat} pesanan tercatat`) + (lain.length ? `, galat lain: ${lain.join('; ')}` : ''),
  );

  const token = crypto.randomUUID();
  const ulang = await kali(5, () => pesan(tamu, token, jamUlang, 'Pemesan Ulang'));
  const galatUlang = ulang.find((u) => u.error)?.error.message;
  const kodeUlang = new Set(ulang.filter((u) => !u.error).map((u) => u.data.kode));
  const tercatatUlang = await jumlahDiJam(jamUlang);
  lapor(
    !galatUlang && kodeUlang.size === 1 && tercatatUlang === 1,
    `5 permintaan dengan token sama: ${kodeUlang.size} kode, ${tercatatUlang} pesanan${galatUlang ? `, galat: ${galatUlang}` : ''}`,
  );

  // Pembayaran berebut dengan pembatalan: salah satu menang, dan semua balasan harus cocok dengan pemenangnya.
  const akhir = [];
  let cocok = true;
  for (const jam of jamBayar.slice(0, 5)) {
    const t = crypto.randomUUID();
    const { kode_bayar: p_kode } = await wajib('Pesan online', pesan(tamu, t, jam, 'Pembayar', 'online'));
    const [batal, ...bayar] = await Promise.all([
      klienBaru().rpc('batalkan_pesanan', { p_token: t }),
      ...Array.from({ length: 3 }, () => klienBaru().rpc('bayar_simulasi', { p_kode })),
    ]);
    const { keadaan } = await wajib('Lihat bayar', tamu.rpc('lihat_bayar', { p_kode }));
    akhir.push(keadaan);
    cocok &&= keadaan === 'lunas'
      ? batal.error?.message === 'TIDAK_BISA_BATAL' && bayar.every((b) => b.data?.keadaan === 'lunas')
      : keadaan === 'batal' && !batal.error && bayar.every((b) => b.error?.message === 'BAYAR_BATAL');
  }
  lapor(cocok && akhir.length > 0, `Bayar berebut dengan batal: ${akhir.join(', ')}`);
}

if (!url || !kunci) {
  console.error('PUBLIC_SUPABASE_URL dan PUBLIC_SUPABASE_KEY belum diisi. Ikuti docs/siapkan-supabase.md, lalu jalankan lagi.');
  process.exitCode = 1;
} else if (kunciRahasia(kunci)) {
  console.error('PUBLIC_SUPABASE_KEY berisi kunci rahasia. Ganti dengan Publishable key (sb_publishable_...), lihat docs/siapkan-supabase.md.');
  process.exitCode = 1;
} else {
  setTimeout(() => {
    console.error('GAGAL  Belum selesai setelah 30 detik.');
    process.exit(1);
  }, 30_000).unref();
  let tamu;
  try {
    tamu = klienBaru();
    await uji(klienBaru(), tamu);
  } catch (galat) {
    lapor(false, galat.message);
  }
  await tamu?.removeAllChannels();
  if (gagal) process.exitCode = 1;
}
