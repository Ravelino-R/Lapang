import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { AuthClient } from '@supabase/supabase-js';

// Node menjalankan .ts langsung, tetapi import.meta.env hanya diisi oleh Astro; isi di sini saat api.ts dimuat.
const env = JSON.stringify({ PUBLIC_SUPABASE_URL: 'http://lapang.test', PUBLIC_SUPABASE_KEY: 'sb_publishable_tes' });
registerHooks({
  load(url, konteks, lanjut) {
    const hasil = lanjut(url, konteks);
    return url.includes('/src/lib/api.ts') ? { ...hasil, source: `import.meta.env = ${env}; ${hasil.source}` } : hasil;
  },
});

const HILANG = [400, { code: 'P0001', message: 'BUKAN_PEMILIK' }];
const detik = () => Math.floor(Date.now() / 1000);
const b64 = (isi) => Buffer.from(JSON.stringify(isi)).toString('base64url');
const sesi = (anonim, habis = detik() + 3600) => [200, {
  access_token: `${b64({ alg: 'HS256' })}.${b64({ exp: habis })}.dGVz`, refresh_token: 'r', token_type: 'bearer',
  expires_in: 3600, expires_at: habis, user: { id: 'u', is_anonymous: anonim },
}];

let nomor = 0;
/** api.ts yang baru, dengan balasan server menurut potongan alamatnya. Balasan berupa daftar dipakai berurutan. */
async function siapkan(t, balasan) {
  const panggilan = [];
  t.mock.method(globalThis, 'fetch', async (alamat) => {
    const nama = Object.keys(balasan).find((n) => String(alamat).includes(n));
    panggilan.push(nama ?? String(alamat));
    const [status, isi] = await balasan[nama].shift();
    return new Response(JSON.stringify(isi), { status, headers: { 'x-supabase-api-version': '2024-01-01' } });
  });
  const api = await import(`../src/lib/api.ts?${nomor++}`);
  return { api, hitung: (nama) => panggilan.filter((p) => p === nama).length };
}

const galat = (api, kode) => (g) => {
  assert.ok(g instanceof api.GalatLapang, String(g));
  assert.equal(g.kode, kode);
  assert.ok(g.cause);
  return true;
};

test('buatDemo mengganti sekali sesi anonim yang penggunanya sudah dihapus', async (t) => {
  const { api, hitung } = await siapkan(t, { signup: [sesi(true), sesi(true)], logout: [[200, {}]], buat_demo: [HILANG, [200, 'kode']] });
  await api.masukDemo();
  assert.equal(await api.buatDemo(), 'kode');
  assert.equal(hitung('signup'), 2);
});

test('buatDemo tidak berulang bila percobaan kedua juga gagal', async (t) => {
  const { api, hitung } = await siapkan(t, { signup: [sesi(true), sesi(true)], logout: [[200, {}]], buat_demo: [HILANG, HILANG] });
  await api.masukDemo();
  await assert.rejects(api.buatDemo(), galat(api, 'BUKAN_PEMILIK'));
  assert.equal(hitung('signup'), 2);
  assert.equal(hitung('buat_demo'), 2);
});

test('sesi email tidak dibuang', async (t) => {
  const { api, hitung } = await siapkan(t, { 'grant_type=password': [sesi(false)], buat_demo: [HILANG, [200, 'kode']] });
  await api.masuk('a@contoh.test', 'x');
  await assert.rejects(api.buatDemo(), galat(api, 'BUKAN_PEMILIK'));
  assert.equal(hitung('logout') + hitung('signup'), 0);
  assert.equal(await api.buatDemo(), 'kode'); // masih masuk dengan sesi yang sama
  assert.equal(hitung('signup'), 0);
});

for (const [fungsi, status, kode] of [['masukDemo', 429, 'TERLALU_SERING'], ['buatDemo', 429, 'TERLALU_SERING'], ['masukDemo', 540, 'LAYANAN_MATI']]) {
  test(`${fungsi}: galat ${status} saat memperbarui sesi tidak menjadi login anonim`, async (t) => {
    const { api, hitung } = await siapkan(t, {
      'grant_type=password': [sesi(false, detik() - 60)],
      'grant_type=refresh_token': [[status, { message: 'x' }]],
    });
    await api.masuk('a@contoh.test', 'x');
    await assert.rejects(api[fungsi](), galat(api, kode));
    assert.equal(hitung('signup') + hitung('buat_demo'), 0);
  });
}

test('tanpa balasan 10 detik menjadi LAYANAN_MATI', async (t) => {
  const { api } = await siapkan(t, { jadwal: [new Promise(() => {})] });
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const hasil = assert.rejects(api.jadwal('k', '2026-01-01'), galat(api, 'LAYANAN_MATI'));
  t.mock.timers.tick(10_000);
  await hasil;
});

test('pewaktu dilepas setelah ada balasan', async (t) => {
  const { api } = await siapkan(t, { jadwal: [[200, {}]] });
  const pasang = t.mock.method(globalThis, 'setTimeout');
  const lepas = t.mock.method(globalThis, 'clearTimeout');
  await api.jadwal('k', '2026-01-01');
  const batas = pasang.mock.calls.find((c) => c.arguments[1] === 10_000);
  assert.ok(batas);
  assert.ok(lepas.mock.calls.some((c) => c.arguments[0] === batas.result));
});

test('janji yang ditolak supabase-js tetap menjadi GalatLapang', async (t) => {
  const { api } = await siapkan(t, {});
  // Penyimpanan browser bisa melempar DOMException, yang `code`-nya berupa angka.
  const asli = new DOMException('ditolak', 'SecurityError');
  for (const nama of ['getSession', 'signOut']) t.mock.method(AuthClient.prototype, nama, async () => { throw asli; });
  for (const fungsi of ['masukDemo', 'buatDemo', 'keluar']) {
    await assert.rejects(api[fungsi](), (g) => galat(api, String(asli.code))(g) && g.cause === asli, fungsi);
  }
});
