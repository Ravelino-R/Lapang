import test from 'node:test';
import assert from 'node:assert/strict';
import { encode } from 'uqr';
import { susunQr } from '../src/lib/qr.mjs';

const alamat = 'https://ravelino-r.github.io/Lapang/bayar/#3f0c1d52-6a5e-4a0b-9f63-0d5a2b7c8e11';
const pengode = (isi) => encode(isi, { ecc: 'M', border: 0 });
const diLubang = ({ x: a, lebar }, x, y) => x >= a && x < a + lebar && y >= a && y < a + lebar;

/** Petak tiap codeword, dibaca zigzag dari kanan bawah seperti pemindai. */
function petakCodeword({ size, types }) {
  const urut = [];
  for (let kanan = size - 1, naik = true; kanan > 0; kanan -= 2, naik = !naik) {
    if (kanan === 6) kanan--; // kolom garis waktu dilewati
    for (let i = 0; i < size; i++) for (const x of [kanan, kanan - 1]) {
      const y = naik ? size - 1 - i : i;
      if (types[y][x] === 0) urut.push([x, y]);
    }
  }
  return Array.from({ length: Math.floor(urut.length / 8) }, (_, i) => urut.slice(i * 8, i * 8 + 8));
}

test('QR: titik sama dengan pengodenya, kecuali tiga penanda sudut dan ruang kok di tengah', () => {
  const { lebar, titik, penanda, lubang } = susunQr(alamat);
  const { data, size } = pengode(alamat);
  assert.equal(lebar, size);
  const ada = new Set(titik.map(([x, y]) => `${x},${y}`));
  const diPenanda = (x, y) => penanda.some(([a, b]) => x >= a && x < a + 7 && y >= b && y < b + 7);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    assert.equal(ada.has(`${x},${y}`), data[y][x] && !diPenanda(x, y) && !diLubang(lubang, x, y), `${x},${y}`);
  }
  assert.equal(penanda.length, 3);
});

test('ruang kok merusak paling banyak separuh codeword yang bisa dipulihkan di tiap blok', () => {
  for (const isi of [alamat, `http://localhost:4180/bayar/#${'a'.repeat(36)}`]) {
    const qr = pengode(isi);
    const { lubang } = susunQr(isi);
    assert.equal(lubang.x * 2 + lubang.lebar, qr.size);
    const codeword = petakCodeword(qr);
    // Versi 5 tingkat M: 134 codeword dalam 2 blok berselang-seling, masing-masing 24 koreksi, jadi pulih sampai 12.
    assert.deepEqual([qr.version, codeword.length], [5, 134]);
    const rusak = [0, 0];
    codeword.forEach((petak, i) => { if (petak.some(([x, y]) => diLubang(lubang, x, y))) rusak[i % 2]++; });
    assert.ok(Math.max(...rusak) <= 6, `rusak per blok: ${rusak}`);
  }
});

test('titik yang bersebelahan menyatu; hanya sudut yang bebas di dua sisi yang membulat', () => {
  const { titik } = susunQr(alamat);
  const ada = new Set(titik.map(([x, y]) => `${x},${y}`));
  for (const [x, y, bulat] of titik) {
    const [atas, kanan, bawah, kiri] = [[x, y - 1], [x + 1, y], [x, y + 1], [x - 1, y]].map((t) => !ada.has(`${t}`));
    assert.deepEqual(bulat, [atas && kiri, atas && kanan, bawah && kanan, bawah && kiri], `${x},${y}`);
  }
});
