import test from 'node:test';
import assert from 'node:assert/strict';
import { encode } from 'uqr';
import { susunQr } from '../src/lib/qr.mjs';

const alamat = 'https://contoh.github.io/Lapang/bayar/#3f0c1d52-6a5e-4a0b-9f63-0d5a2b7c8e11';

test('QR: titik sama dengan pengodenya, kecuali tiga penanda sudut dan ruang kok di tengah', () => {
  const { lebar, titik, penanda, lubang } = susunQr(alamat);
  const { data, size } = encode(alamat, { ecc: 'H', border: 0 });
  assert.equal(lebar, size);
  const ada = new Set(titik.map(String));
  const diPenanda = (x, y) => penanda.some(([a, b]) => x >= a && x < a + 7 && y >= b && y < b + 7);
  const diLubang = (x, y) => x >= lubang.x && x < lubang.x + lubang.lebar && y >= lubang.x && y < lubang.x + lubang.lebar;
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    assert.equal(ada.has(`${x},${y}`), data[y][x] && !diPenanda(x, y) && !diLubang(x, y), `${x},${y}`);
  }
  assert.equal(penanda.length, 3);
});

test('ruang kok tepat di tengah dan jauh di bawah 30% yang bisa dipulihkan', () => {
  for (const a of [alamat, `http://localhost:4180/bayar/#${'a'.repeat(36)}`]) {
    const { lebar, lubang } = susunQr(a);
    assert.equal(lubang.x * 2 + lubang.lebar, lebar);
    assert.ok(lubang.lebar ** 2 / lebar ** 2 < 0.06);
  }
});
