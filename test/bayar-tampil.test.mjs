import test from 'node:test';
import assert from 'node:assert/strict';
import { keadaanPesanan, kirimSelamaTetap, sisaKini, statusBayar, tulisSisa } from '../src/lib/bayar.mjs';

const pesanan = (isi) => ({ status: 'aktif', lunas: false, metode: 'online', sisa_detik: 900, ...isi });

test('keadaan pesanan untuk pemesan', () => {
  const k = (isi) => keadaanPesanan(pesanan(isi));
  assert.equal(k({}), 'menunggu');
  assert.equal(k({ lunas: true, sisa_detik: null }), 'lunas');
  assert.equal(k({ status: 'batal', sisa_detik: 0 }), 'habis');
  assert.equal(k({ status: 'batal', sisa_detik: null }), 'batal');
  assert.equal(k({ metode: 'tempat', sisa_detik: null }), 'tempat');
  assert.equal(k({ metode: 'tempat', sisa_detik: null, lunas: true }), 'tempat'); // tampil seperti sebelum ada bayar online
  assert.equal(k({ metode: 'tempat', sisa_detik: null, status: 'batal' }), 'batal');
});

test('sisa waktu berkurang menurut waktu yang berlalu, dan berhenti di nol', () => {
  assert.equal(sisaKini(900, 5000, 5000), 900);
  assert.equal(sisaKini(900, 5000, 5999), 900); // detik yang belum penuh tidak dikurangi
  assert.equal(sisaKini(900, 5000, 65_000), 840);
  assert.equal(sisaKini(2, 0, 2000), 0);
  assert.equal(sisaKini(2, 0, 9e9), 0);
});

test('sisa waktu ditulis menit:detik', () => {
  assert.deepEqual([900, 61, 9, 0].map(tulisSisa), ['15:00', '1:01', '0:09', '0:00']);
});

test('status bayar untuk pemilik', () => {
  const s = (isi) => statusBayar(pesanan(isi));
  assert.equal(s({}), 'Menunggu bayar');
  assert.equal(s({ lunas: true }), 'Lunas online');
  assert.equal(s({ metode: 'tempat', lunas: true }), 'Lunas');
  assert.equal(s({ metode: 'tempat' }), 'Belum lunas');
  assert.equal(s({ status: 'batal' }), 'Dibatalkan');
  assert.equal(s({ status: 'batal', lunas: true }), 'Dibatalkan');
  assert.equal(s({ status: 'batal', batas_bayar: '2026-12-26T01:00:00Z' }), 'Batal, waktu bayar habis');
});

test('balasan bayar untuk kode lama dibuang bila alamatnya sudah berganti, berhasil maupun gagal', async () => {
  let alamat = 'A';
  const kirim = (hasil, pindah) => kirimSelamaTetap('A', () => alamat, async () => {
    alamat = pindah;
    if (hasil instanceof Error) throw hasil;
    return hasil;
  });
  const galat = new Error('putus');
  assert.deepEqual(await kirim('lunas', 'A'), { hasil: 'lunas' });
  assert.deepEqual(await kirim(galat, 'A'), { galat });
  assert.equal(await kirim('lunas', 'B'), null);
  assert.equal(await kirim(galat, 'B'), null);
});
