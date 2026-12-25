import test from 'node:test';
import assert from 'node:assert/strict';
import { ketuk } from '../src/lib/pilihan.mjs';

const semua = () => true;
const satu = { lapanganId: 'a', mulai: 19, selesai: 20 };
const tiga = { lapanganId: 'a', mulai: 18, selesai: 21 };

test('ketuk pertama memilih satu jam, ketuk lagi membatalkan', () => {
  assert.deepEqual(ketuk(null, 'a', 19, semua), satu);
  assert.equal(ketuk(satu, 'a', 19, semua), null);
});

test('jam yang bersambung memperpanjang pilihan', () => {
  assert.deepEqual(ketuk(satu, 'a', 20, semua), { ...satu, selesai: 21 });
  assert.deepEqual(ketuk(satu, 'a', 18, semua), { ...satu, mulai: 18 });
  assert.deepEqual(ketuk(tiga, 'a', 21, semua), { ...tiga, selesai: 22 }); // tepat 4 jam
  assert.deepEqual(ketuk(tiga, 'a', 17, semua), { ...tiga, mulai: 17 });
});

test('lapangan lain, jam tidak bersambung, atau lebih dari 4 jam memulai pilihan baru', () => {
  assert.deepEqual(ketuk(satu, 'b', 10, semua), { lapanganId: 'b', mulai: 10, selesai: 11 });
  assert.deepEqual(ketuk(satu, 'b', 20, semua), { lapanganId: 'b', mulai: 20, selesai: 21 });
  assert.deepEqual(ketuk(satu, 'a', 22, semua), { lapanganId: 'a', mulai: 22, selesai: 23 });
  assert.deepEqual(ketuk({ lapanganId: 'a', mulai: 15, selesai: 19 }, 'a', 19, semua), satu);
  assert.deepEqual(ketuk({ lapanganId: 'a', mulai: 20, selesai: 24 }, 'a', 19, semua), satu);
});

test('ketuk ujung memendekkan, ketuk tengah memulai lagi di jam itu', () => {
  assert.deepEqual(ketuk(tiga, 'a', 18, semua), { ...tiga, mulai: 19 });
  assert.deepEqual(ketuk(tiga, 'a', 20, semua), { ...tiga, selesai: 20 });
  assert.deepEqual(ketuk(tiga, 'a', 19, semua), satu);
});

test('jam yang tidak kosong tidak mengubah pilihan', () => {
  assert.equal(ketuk(null, 'a', 19, () => false), null);
  assert.deepEqual(ketuk(satu, 'a', 20, (j) => j !== 20), satu);
});
