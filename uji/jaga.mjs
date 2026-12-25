// Memanggil database sekali, supaya proyek Supabase gratis tidak dijeda karena sepi. Dipakai .github/workflows/jaga.yml.
// GOR-nya sengaja tidak ada: GOR_TIDAK_ADA berarti API dan database menjawab. Balasan lain dianggap gangguan.
import { hariIni } from '../src/lib/waktu.mjs';
import { kunci, url } from './kunci.mjs';

async function periksa() {
  let balasan, teks;
  try {
    balasan = await fetch(new URL('/rest/v1/rpc/jadwal', url), {
      method: 'POST',
      headers: { apikey: kunci, 'content-type': 'application/json' },
      body: JSON.stringify({ p_kode: 'tidak-ada', p_tanggal: hariIni() }),
      signal: AbortSignal.timeout(30_000),
    });
    teks = await balasan.text();
  } catch (galat) {
    return `Supabase tidak menjawab (${galat.cause?.code ?? galat.name}). Proyeknya mungkin dijeda, atau PUBLIC_SUPABASE_URL salah.`;
  }
  let isi = {};
  try {
    isi = JSON.parse(teks) ?? {};
  } catch {} // misalnya halaman "proyek dijeda"
  if (isi.code === 'P0001' && isi.message === 'GOR_TIDAK_ADA') return '';
  const rinci = [isi.code, isi.message].filter(Boolean).join(': ') || 'balasannya bukan dari database';
  return `Balasan tidak seperti yang diharapkan (HTTP ${balasan.status}, ${rinci}). Periksa apakah proyeknya dijeda di dashboard Supabase.`;
}

const masalah = await periksa();
if (masalah) {
  console.error(`GAGAL  ${masalah}`);
  process.exitCode = 1;
} else {
  console.log('SEHAT  Database menjawab.');
}
