import test from 'node:test';
import assert from 'node:assert/strict';
import { bacaHarga, tulisHarga, periksaGor, periksaLapangan, periksaLibur } from '../src/lib/pengaturan.mjs';

test('harga dibaca dengan atau tanpa titik ribuan', () => {
  for (const [teks, n] of [['80000', 80000], ['80.000', 80000], [' Rp 1.250.000 ', 1250000], ['0', 0]]) assert.equal(bacaHarga(teks), n, teks);
  for (const teks of ['', 'abc', '-5', '80,5', '1.5', '80.00', '2147483648']) assert.equal(bacaHarga(teks), null, teks);
  assert.equal(tulisHarga(1250000), '1.250.000');
});

const gor = { nama: 'G', jam_buka: 8, jam_tutup: 23, ramai_mulai: 20, ramai_selesai: 23 };
const salahGor = (isi) => Object.keys(periksaGor({ ...gor, ...isi }));

test('pengaturan GOR mengikuti batas database', () => {
  assert.deepEqual(salahGor({}), []);
  assert.deepEqual(salahGor({ jam_buka: 0, jam_tutup: 24, ramai_mulai: 0, ramai_selesai: 24 }), []);
  assert.deepEqual(salahGor({ ramai_mulai: 9, ramai_selesai: 9 }), []); // tanpa jam ramai
  assert.deepEqual(salahGor({ jam_tutup: 8 }), ['jam_tutup']);
  assert.deepEqual(salahGor({ jam_tutup: 25 }), ['jam_tutup']);
  assert.deepEqual(salahGor({ ramai_selesai: 19 }), ['ramai_selesai']);
  assert.deepEqual(salahGor({ nama: '   ' }), ['nama']);
  assert.deepEqual(salahGor({ nama: 'x'.repeat(61) }), ['nama']);
});

test('pengaturan lapangan mengikuti batas database', () => {
  const l = { nama: 'Lap 1', harga_biasa: 0, harga_ramai: 10 };
  assert.deepEqual(periksaLapangan(l), {});
  assert.deepEqual(Object.keys(periksaLapangan({ nama: '', harga_biasa: null, harga_ramai: null })), ['nama', 'harga_biasa', 'harga_ramai']);
});

test('hari libur dari hari ini sampai 366 hari ke depan, dan belum libur', () => {
  const galat = (tanggal, daftar = []) => periksaLibur(tanggal, daftar, '2026-12-25');
  assert.deepEqual([galat('2026-12-25'), galat('2027-12-26')], ['', '']);
  for (const t of ['', '2026-12-24', '2027-12-27', '12027-01-01']) assert.equal(galat(t), 'Pilih tanggal dari hari ini sampai Min 26 Des 2027.', t);
  assert.equal(galat('2026-12-31', ['2026-12-31']), 'Tanggal itu sudah libur.');
});
