import test from 'node:test';
import assert from 'node:assert/strict';
import { AuthApiError, AuthRetryableFetchError, AuthUnknownError } from '@supabase/supabase-js';
import { kodeGalat } from '../src/lib/galat.mjs';
import { pesanGalat } from '../src/lib/teks.mjs';

const umum = pesanGalat('TIDAK_DIKENAL');

test('kode dari fungsi SQL diteruskan', () => {
  assert.equal(kodeGalat({ code: 'P0001', message: 'JAM_TERISI' }, 400), 'JAM_TERISI');
});

test('deadlock di database bukan layanan mati: tidak ada yang tersimpan, tinggal diulang', () => {
  assert.equal(kodeGalat({ code: '40P01', message: 'deadlock detected' }, 500), 'BERTABRAKAN');
});

test('jaringan putus, galat server, dan proyek dijeda menjadi LAYANAN_MATI', () => {
  assert.equal(kodeGalat({ code: '', message: 'TypeError: fetch failed' }, 0), 'LAYANAN_MATI');
  for (const status of [500, 503, 540]) assert.equal(kodeGalat({ message: 'x' }, status), 'LAYANAN_MATI', String(status));
  assert.equal(kodeGalat(new AuthRetryableFetchError('fetch failed', 0)), 'LAYANAN_MATI');
  assert.equal(kodeGalat(new AuthApiError('paused', 540, undefined)), 'LAYANAN_MATI');
  assert.equal(kodeGalat(new AuthUnknownError('bukan JSON', new SyntaxError())), 'LAYANAN_MATI');
});

test('login salah dan terlalu sering punya kode sendiri', () => {
  assert.equal(kodeGalat(new AuthApiError('Invalid login credentials', 400, 'invalid_credentials')), 'MASUK_GAGAL');
  assert.equal(kodeGalat(new AuthApiError('Request rate limit reached', 429, 'over_request_rate_limit')), 'TERLALU_SERING');
});

test('tanggal libur yang ditolak database tidak dianggap kehilangan izin', () => {
  const galat = { code: '42501', message: 'new row violates row-level security policy "batas_tanggal" for table "libur"' };
  assert.equal(kodeGalat(galat, 403), 'LIBUR_TIDAK_SAH');
});

test('galat lain tetap punya kode dan memakai pesan umum', () => {
  for (const [galat, status] of [
    [{ code: '42501', message: 'permission denied' }, 401],
    [{ message: 'halaman bukan JSON' }, 404],
    [{ code: 'P0001', message: '' }, 400],
    [new AuthApiError('Anonymous sign-ins are disabled', 422, 'anonymous_provider_disabled'), undefined],
  ]) {
    const kode = kodeGalat(galat, status);
    assert.ok(kode);
    assert.equal(pesanGalat(kode), umum, kode);
  }
});
