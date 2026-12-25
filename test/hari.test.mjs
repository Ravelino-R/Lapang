import test from 'node:test';
import assert from 'node:assert/strict';
import { papanHari, hitungHari, cariTelepon } from '../src/lib/hari.mjs';

const lap = (id, aktif = true) => ({ id, nama: id.toUpperCase(), urutan: 1, harga_biasa: 80, harga_ramai: 100, aktif });
const gor = (isi = {}) => ({ jam_buka: 18, jam_tutup: 21, libur: [], lapangan: [lap('a'), lap('b')], ...isi });
const pesanan = (id, lapangan_id, jam_mulai, jam_selesai, isi = {}) =>
  ({ id, lapangan_id, jam_mulai, jam_selesai, nama: id, wa: null, asal: 'online', status: 'aktif', lunas: false, ...isi });
const jam = (...keadaan) => keadaan.map((k, i) => ({ jam: 18 + i, harga: 80 + i, keadaan: k }));
const jadwal = (a, b, isi = {}) => ({ tanggal: '2026-12-26', libur: false, lapangan: [{ id: 'a', jam: a }, { id: 'b', jam: b }], ...isi });
const papan = (g, j, p) => papanHari({ gor: g, jadwal: j, pesanan: p, tanggal: '2026-12-26' });
const ringkas = (kolom) => kolom.petak.map((p) => (p.pesanan ? `${p.pesanan.id}${p.jam === p.pesanan.jam_mulai ? '' : '+'}` : p.jenis));

test('pesanan mengisi jamnya, dan jam kosong memakai harga dari server', () => {
  const h = papan(gor(), jadwal(jam('lewat', 'terisi', 'terisi'), jam('lewat', 'kosong', 'kosong')), [pesanan('x', 'a', 19, 21)]);
  assert.deepEqual([h.buka, h.tutup], [18, 21]);
  assert.deepEqual(h.lapangan.map(ringkas), [['lewat', 'x', 'x+'], ['lewat', 'kosong', 'kosong']]);
  assert.equal(h.lapangan[1].petak[2].harga, 82);
});

test('pesanan yang batal tidak mengisi petak', () => {
  const h = papan(gor(), jadwal(jam('kosong', 'kosong', 'kosong'), []), [pesanan('x', 'a', 19, 21, { status: 'batal' })]);
  assert.deepEqual(ringkas(h.lapangan[0]), ['kosong', 'kosong', 'kosong']);
});

test('pesanan di luar jam buka baru tetap terlihat, jam lain di sekitarnya tutup', () => {
  const h = papan(gor(), jadwal(jam('kosong', 'kosong', 'kosong'), jam('kosong', 'kosong', 'kosong')), [
    pesanan('pagi', 'a', 16, 17), pesanan('malam', 'b', 20, 23),
  ]);
  assert.deepEqual([h.buka, h.tutup], [16, 23]);
  assert.deepEqual(h.lapangan.map(ringkas), [
    ['pagi', 'tutup', 'kosong', 'kosong', 'kosong', 'tutup', 'tutup'],
    ['tutup', 'tutup', 'kosong', 'kosong', 'malam', 'malam+', 'malam+'],
  ]);
});

test('lapangan nonaktif hanya tampil bila masih punya pesanan aktif', () => {
  const g = gor({ lapangan: [lap('a'), lap('b', false), lap('c', false)] });
  const h = papan(g, jadwal(jam('kosong', 'kosong', 'kosong'), []), [pesanan('x', 'b', 18, 19), pesanan('y', 'c', 18, 19, { status: 'batal' })]);
  assert.deepEqual(h.lapangan.map((l) => [l.id, l.aktif]), [['a', true], ['b', false]]);
  assert.deepEqual(ringkas(h.lapangan[1]), ['x', 'tutup', 'tutup']);
});

test('hari libur: pesanannya tetap ada, jam lain libur', () => {
  const dariGor = papan(gor({ libur: ['2026-12-26'] }), null, [pesanan('x', 'a', 18, 19)]);
  assert.equal(dariGor.libur, true);
  assert.deepEqual(dariGor.lapangan.map(ringkas), [['x', 'libur', 'libur'], ['libur', 'libur', 'libur']]);
  assert.equal(papan(gor(), jadwal(jam('kosong', 'kosong', 'kosong'), [], { libur: true }), []).libur, true);
});

test('tanggal yang sudah lewat tidak punya jadwal: jam tanpa pesanan sudah lewat', () => {
  const h = papan(gor(), null, [pesanan('x', 'a', 20, 22)]);
  assert.deepEqual(h.lapangan.map(ringkas), [['lewat', 'lewat', 'x', 'x+'], ['lewat', 'lewat', 'lewat', 'tutup']]);
});

test('jam yang terisi tanpa pesanan yang dikenal tidak ditawarkan sebagai kosong', () => {
  assert.deepEqual(ringkas(papan(gor(), jadwal(jam('terisi', 'kosong', 'kosong'), []), []).lapangan[0]), ['terisi', 'kosong', 'kosong']);
});

test('hitungHari hanya menghitung yang aktif', () => {
  const semua = [pesanan('x', 'a', 18, 19), pesanan('y', 'a', 19, 20, { lunas: true }), pesanan('z', 'a', 20, 21, { status: 'batal' })];
  assert.deepEqual(hitungHari(semua), { jumlah: 2, belumLunas: 1, menunggu: 0 });
  const online = [pesanan('x', 'a', 18, 19, { metode: 'online' }), pesanan('y', 'a', 19, 20, { metode: 'online', lunas: true }), pesanan('z', 'a', 20, 21)];
  assert.deepEqual(hitungHari(online), { jumlah: 3, belumLunas: 1, menunggu: 1 });
});

test('cariTelepon menemukan pesanan yang balasannya hilang, bukan pesanan lama atau milik orang lain', () => {
  const isi = { lapangan: 'a', tanggal: '2026-12-26', mulai: 18, selesai: 20, nama: '  Bu   Tini ', wa: '' };
  const baru = pesanan('n', 'a', 18, 20, { nama: 'Bu Tini', asal: 'telepon' });
  const cari = (semua, dikenal = []) => cariTelepon(semua, { isi, dikenal: new Set(dikenal) })?.id;
  assert.equal(cari([baru]), 'n');
  assert.equal(cari([{ ...baru, status: 'batal' }]), 'n'); // sudah masuk, lalu dibatalkan di tempat lain
  assert.equal(cari([baru], ['n']), undefined);
  assert.equal(cari([{ ...baru, asal: 'online' }]), undefined);
  assert.equal(cari([{ ...baru, nama: 'Bu Tina' }]), undefined);
  assert.equal(cari([{ ...baru, jam_selesai: 19 }]), undefined);
  assert.equal(cari([{ ...baru, lapangan_id: 'b' }]), undefined);
});
