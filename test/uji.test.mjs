import test from 'node:test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { createServer } from 'node:http';

/** Menjalankan skrip di uji/ dengan alamat dan kunci ini. */
const jalankan = (skrip, PUBLIC_SUPABASE_URL, PUBLIC_SUPABASE_KEY) =>
  new Promise((selesai) => {
    execFile(process.execPath, [`uji/${skrip}.mjs`], { env: { ...process.env, PUBLIC_SUPABASE_URL, PUBLIC_SUPABASE_KEY } }, (galat, keluar, salah) =>
      selesai({ kode: galat?.code ?? 0, teks: keluar + salah }));
  });
const jwt = (role) => `a.${Buffer.from(JSON.stringify({ role })).toString('base64url')}.c`;
const URL_TES = 'http://lapang.test';

test('alamat atau kunci yang kosong dan kunci rahasia ditolak tanpa menampilkan isinya', async () => {
  assert.equal((await jalankan('kunci', URL_TES, 'sb_publishable_tes')).kode, 0);
  assert.equal((await jalankan('kunci', URL_TES, jwt('anon'))).kode, 0);
  const kosong = await jalankan('kunci', '', ' ');
  assert.equal(kosong.kode, 1);
  assert.match(kosong.teks, /PUBLIC_SUPABASE_URL dan PUBLIC_SUPABASE_KEY belum diisi/);
  for (const rahasia of ['sb_secret_abc', jwt('service_role')]) {
    const { kode, teks } = await jalankan('kunci', URL_TES, rahasia);
    assert.equal(kode, 1);
    assert.match(teks, /kunci rahasia/);
    assert.ok(!teks.includes(rahasia));
  }
});

test('jaga: hanya GOR_TIDAK_ADA yang dianggap sehat', async (t) => {
  let balasan;
  const server = createServer((_, res) => res.writeHead(balasan[0]).end(balasan[1])).listen(0, '127.0.0.1');
  await new Promise((siap) => server.once('listening', siap));
  t.after(() => server.close());
  const jaga = (...isi) => {
    balasan = isi;
    return jalankan('jaga', `http://127.0.0.1:${server.address().port}`, 'sb_publishable_tes');
  };
  assert.equal((await jaga(400, '{"code":"P0001","message":"GOR_TIDAK_ADA"}')).kode, 0);
  for (const [status, isi, pesan] of [
    [200, '{}', /HTTP 200/],
    [200, 'null', /HTTP 200/],
    [400, '{"code":"P0001","message":"TANGGAL_TIDAK_SAH"}', /TANGGAL_TIDAK_SAH/],
    [401, '{"message":"Invalid API key"}', /HTTP 401, Invalid API key/],
    [540, '<html>paused</html>', /HTTP 540.*dijeda/],
  ]) {
    const { kode, teks } = await jaga(status, isi);
    assert.equal(kode, 1, isi);
    assert.match(teks, pesan);
  }
});
