import test from 'node:test';
import assert from 'node:assert/strict';
import { batangJam, labelMinggu } from '../src/lib/ringkas.mjs';

test('panjang batang sebanding dengan jam tersibuk', () => {
  const h = batangJam([{ jam: 18, terpesan: 2 }, { jam: 19, terpesan: 4 }, { jam: 20, terpesan: 0 }, { jam: 21, terpesan: 4 }]);
  assert.deepEqual(h.batang.map((b) => b.persen), [50, 100, 0, 100]);
  assert.deepEqual(h.tersibuk, [19, 21]);
});

test('minggu tanpa pesanan tidak punya jam tersibuk', () => {
  const h = batangJam([{ jam: 18, terpesan: 0 }]);
  assert.deepEqual(h, { batang: [{ jam: 18, terpesan: 0, persen: 0 }], tersibuk: [] });
});

test('label minggu dari Senin sampai Minggu', () => {
  assert.equal(labelMinggu('2026-12-21'), 'Sen 21 Des – Min 27 Des');
  assert.equal(labelMinggu('2026-12-28'), 'Sen 28 Des – Min 3 Jan');
});
