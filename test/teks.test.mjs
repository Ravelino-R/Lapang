import test from 'node:test';
import assert from 'node:assert/strict';
import { rupiah, jam, rapikanWa, pesanGalat, ribu, rapikanNama, namaSah } from '../src/lib/teks.mjs';

test('nomor WhatsApp disimpan seragam', () => {
  for (const t of ['0812 3456 7890', '+62 812-3456-7890', '6281234567890']) assert.equal(rapikanWa(t), '6281234567890', t);
  assert.equal(rapikanWa('081234567'), '6281234567'); // terpendek
  assert.equal(rapikanWa('0812345678901'), '62812345678901'); // terpanjang
});

test('nomor yang bukan ponsel Indonesia ditolak', () => {
  for (const t of ['', '12345', '0212345678', 'abc', '08123456', '08123456789012', '0812abc34567890']) assert.equal(rapikanWa(t), null, t);
});

test('rupiah dan jam', () => {
  assert.equal(rupiah(180000), 'Rp180.000');
  assert.equal(rupiah(1234567), 'Rp1.234.567');
  assert.equal(rupiah(0), 'Rp0');
  assert.equal(jam(9), '09.00');
  assert.equal(jam(24), '24.00');
});

test('setiap kode galat punya pesan sendiri', () => {
  const kode = ['GOR_TIDAK_ADA', 'JAM_TERISI', 'JAM_LEWAT', 'JAM_TIDAK_SAH', 'TANGGAL_TIDAK_SAH', 'LIBUR', 'NAMA_TIDAK_SAH',
    'WA_TIDAK_SAH', 'PENUH', 'PESANAN_TIDAK_ADA', 'TIDAK_BISA_BATAL', 'BUKAN_PEMILIK', 'LAYANAN_MATI',
    'MASUK_GAGAL', 'TERLALU_SERING', 'METODE_TIDAK_SAH', 'BAYAR_ONLINE_TIDAK_ADA', 'BAYAR_TIDAK_ADA', 'BAYAR_HABIS', 'JAM_RAGU',
    'BAYAR_BATAL', 'AKSI_TIDAK_SAH', 'SUDAH_BATAL', 'BERTABRAKAN', 'LIBUR_TIDAK_SAH'];
  const umum = pesanGalat('TIDAK_DIKENAL');
  assert.match(umum, /coba lagi/i);
  const pesan = kode.map(pesanGalat);
  assert.equal(new Set([umum, ...pesan]).size, kode.length + 1);
  assert.match(pesanGalat('NAMA_TIDAK_SAH'), /2 sampai 60/);
  assert.match(pesanGalat('PENUH'), /200/);
  assert.match(pesanGalat('MASUK_GAGAL'), /kata sandi/);
  assert.match(pesanGalat('TERLALU_SERING'), /nanti/);
  assert.equal(pesanGalat('toString'), umum);
});

test('ribu menulis harga pendek untuk petak jadwal', () => {
  assert.equal(ribu(80000), '80rb');
  assert.equal(ribu(82500), '82,5rb');
  assert.equal(ribu(1250000), '1250rb');
});

test('nama dirapikan dan panjangnya dihitung seperti di database', () => {
  assert.equal(rapikanNama('  Bu \u00a0 Tini '), 'Bu Tini');
  for (const t of ['Al', 'x'.repeat(60), '😀'.repeat(31)]) assert.equal(namaSah(t), true, t);
  for (const t of ['', ' a ', 'x'.repeat(61), '😀']) assert.equal(namaSah(t), false, t);
});
