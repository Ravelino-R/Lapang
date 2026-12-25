import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { AuthClient, SupabaseClient } from '@supabase/supabase-js';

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

test('sesi email yang hilang di tengah jalan tidak diganti login anonim', async (t) => {
  const { api, hitung } = await siapkan(t, { signup: [sesi(true)], buat_demo: [HILANG, [200, 'kode']] });
  const [, { user }] = sesi(false);
  t.mock.method(AuthClient.prototype, 'getSession', async () =>
    ({ data: { session: hitung('buat_demo') ? null : { access_token: 'a', user } }, error: null }));
  await assert.rejects(api.buatDemo(), galat(api, 'BUKAN_PEMILIK'));
  assert.equal(hitung('signup'), 0);
});

test('gagal menutup saluran tidak menjadi galat lepas dan tidak menghalangi pantauan berikutnya', async (t) => {
  const { api } = await siapkan(t, {});
  const lepas = [];
  const catat = (g) => lepas.push(g);
  process.on('unhandledRejection', catat);
  t.after(() => process.off('unhandledRejection', catat));
  const saluran = { on: () => saluran, subscribe: t.mock.fn(() => saluran) };
  t.mock.method(SupabaseClient.prototype, 'channel', () => saluran);
  t.mock.method(SupabaseClient.prototype, 'removeChannel', async () => { throw new Error('putus'); });
  const jeda = () => new Promise((lanjut) => setImmediate(lanjut));
  const berhenti = api.pantau('k', () => {});
  await jeda();
  berhenti();
  await jeda();
  api.pantau('k', () => {});
  await jeda();
  assert.equal(saluran.subscribe.mock.callCount(), 2);
  assert.deepEqual(lepas, []);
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

test('sesiMasuk membedakan tanpa sesi, demo, dan email tanpa membuat sesi baru', async (t) => {
  const { api, hitung } = await siapkan(t, { signup: [sesi(true)], 'grant_type=password': [sesi(false)] });
  assert.equal(await api.sesiMasuk(), null);
  assert.equal(hitung('signup'), 0);
  await api.masukDemo();
  assert.deepEqual(await api.sesiMasuk(), { anonim: true });
  await api.masuk('a@contoh.test', 'x'); // mengganti sesi anonim
  assert.deepEqual(await api.sesiMasuk(), { anonim: false });
});

test('hitungPesanan menghitung pesanan aktif di server mulai hari ini', async (t) => {
  const { api } = await siapkan(t, {});
  const alamat = [];
  t.mock.method(globalThis, 'fetch', async (a) => {
    alamat.push(new URL(String(a)).searchParams);
    return new Response('[]', { status: 200, headers: { 'content-range': '0-0/7' } });
  });
  const isi = (n) => Object.fromEntries(alamat[n]);
  assert.equal(await api.hitungPesanan({ buka: 9, tutup: 22 }), 7);
  assert.equal(isi(0).status, 'eq.aktif');
  assert.match(isi(0).tanggal, /^gte\.\d{4}-\d{2}-\d{2}$/);
  assert.equal(isi(0).or, '(jam_mulai.lt.9,jam_selesai.gt.22)');
  await api.hitungPesanan({ tanggal: '2026-12-26' });
  assert.deepEqual(alamat[1].getAll('tanggal').includes('eq.2026-12-26'), true);
  await api.hitungPesanan({ lapangan: 'x' });
  assert.equal(isi(2).lapangan_id, 'eq.x');
});

test('hitungPesanan yang ditolak menjadi GalatLapang, bukan nol', async (t) => {
  const { api } = await siapkan(t, { pesanan: [[401, { code: '42501', message: 'x' }]] });
  await assert.rejects(api.hitungPesanan({ lapangan: 'x' }), galat(api, '42501'));
});

test('pesan mengirim metode hanya bila dipilih', async (t) => {
  const { api } = await siapkan(t, {});
  const kiriman = [];
  t.mock.method(globalThis, 'fetch', async (alamat, { body }) => {
    kiriman.push([new URL(String(alamat)).pathname.split('/').at(-1), JSON.parse(body)]);
    return new Response('{}', { status: 200 });
  });
  const isi = { lapangan: 'l', tanggal: '2026-12-26', mulai: 9, selesai: 10, nama: 'Budi', wa: '0812' };
  await api.pesan('k', 't', isi);
  await api.pesan('k', 't', { ...isi, metode: 'online' });
  assert.equal('p_metode' in kiriman[0][1], false);
  assert.equal(kiriman[1][1].p_metode, 'online');
  await api.lihatBayar('b');
  await api.bayarSimulasi('b');
  assert.deepEqual(kiriman.slice(2), [['lihat_bayar', { p_kode: 'b' }], ['bayar_simulasi', { p_kode: 'b' }]]);
});
