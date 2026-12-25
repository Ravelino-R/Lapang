import test from 'node:test';
import assert from 'node:assert/strict';
import { cocokkan, setelahTercatat, tambahRagu } from '../src/lib/ragu.mjs';

const isi = (lapangan, nama = lapangan, ganti = {}) => ({ lapangan, tanggal: '2027-01-07', mulai: 10, selesai: 11, nama, wa: '', ...ganti });
const kirim = (i, dikenal = []) => ({ isi: i, dikenal: new Set(dikenal) });
const tercatat = (i, id = i.nama) => ({
  id, lapangan_id: i.lapangan, jam_mulai: i.mulai, jam_selesai: i.selesai, nama: i.nama, asal: 'telepon', status: 'aktif', lunas: false,
});
const A = isi('a');
const B = isi('b');
const cek = (daftar, ...pesanan) => cocokkan(daftar, { '2027-01-07': pesanan });
const nama = (daftar) => daftar.map((r) => r.isi.nama);

test('balasan A dan B hilang: B tidak menghapus ingatan tentang A', () => {
  const daftar = tambahRagu(tambahRagu([], kirim(A)), kirim(B));
  assert.deepEqual(nama(daftar), ['a', 'b']);
  assert.deepEqual(daftar.map((r) => r.diganti), [true, false]); // sesudah A masih ada yang dikirim
});

test('A tiba terlambat, lalu B: masing-masing dikabarkan sekali lalu dilepas', () => {
  const satu = cek(tambahRagu(tambahRagu([], kirim(A)), kirim(B)), tercatat(A));
  assert.deepEqual(satu.masuk.map((m) => [m.pesanan.id, m.ragu.isi.nama]), [['a', 'a']]);
  assert.deepEqual(nama(satu.sisa), ['b']);
  const dua = cek(satu.sisa, tercatat(A), tercatat(B));
  assert.deepEqual(dua.masuk.map((m) => m.pesanan.id), ['b']);
  assert.deepEqual(dua.sisa, []);
});

test('tidak ada yang tiba: keduanya tetap diingat dan sudah diperiksa', () => {
  const daftar = tambahRagu(tambahRagu([], kirim(A)), kirim(B));
  assert.deepEqual(daftar.map((r) => r.dicek), [false, false]);
  const { masuk, sisa } = cek(daftar);
  assert.deepEqual(masuk, []);
  assert.deepEqual(sisa.map((r) => [r.isi.nama, r.dicek]), [['a', true], ['b', true]]);
});

test('keduanya ditemukan sekaligus', () => {
  const { masuk, sisa } = cek(tambahRagu(tambahRagu([], kirim(A)), kirim(B)), tercatat(B), tercatat(A));
  assert.deepEqual(masuk.map((m) => m.pesanan.id), ['a', 'b']);
  assert.deepEqual(sisa, []);
});

test('tanggal yang belum dimuat tidak dianggap sudah diperiksa', () => {
  const { sisa } = cek(tambahRagu([], kirim(isi('a', 'a', { tanggal: '2027-01-06' }))), tercatat(A));
  assert.deepEqual(sisa.map((r) => r.dicek), [false]);
});

test('pengiriman ulang yang sama tidak menjadi dua ingatan, dan tetap memakai daftar kenal yang pertama', () => {
  const [satu, ...lain] = tambahRagu(cek(tambahRagu([], kirim(A))).sisa, kirim(A, ['a']));
  assert.deepEqual(lain, []);
  assert.equal(satu.dicek, false);
  assert.equal(cek([satu], tercatat(A)).masuk.length, 1); // pengiriman pertama tiba di antara keduanya
});

test('jam yang sama dengan nama lain: salah satu masuk, yang lain ikut dilepas', () => {
  const daftar = tambahRagu(tambahRagu([], kirim(A)), kirim(isi('a', 'lain')));
  assert.equal(daftar.length, 2);
  const { masuk, sisa } = cek(daftar, tercatat(A));
  assert.equal(masuk.length, 1);
  assert.deepEqual(sisa, []);
});

test('pesanan yang tercatat melepas ingatan untuk jam itu saja', () => {
  const sisa = setelahTercatat(tambahRagu(tambahRagu([], kirim(A)), kirim(B)), B);
  assert.deepEqual(sisa.map((r) => [r.isi.nama, r.diganti]), [['a', true]]);
});
