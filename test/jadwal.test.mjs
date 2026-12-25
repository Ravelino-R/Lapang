import test from 'node:test';
import assert from 'node:assert/strict';
import { jamRamai, alasanLepas, totalPilihan, tandaPesanan, kunciPesanan, bertumpuk } from '../src/lib/jadwal.mjs';

const lapangan = (id, harga, keadaan = {}) => ({
  id, nama: id, jam: harga.map((h, i) => ({ jam: 18 + i, harga: h, keadaan: keadaan[18 + i] ?? 'kosong' })),
});
const jadwal = (...l) => ({ nama: 'G', tanggal: '2026-12-26', libur: false, jam_buka: 18, jam_tutup: 22, lapangan: l });
const pilihan = { lapanganId: 'a', mulai: 19, selesai: 21 };

test('jam ramai adalah jam yang lebih mahal dari harga terendah lapangan itu', () => {
  assert.deepEqual([...jamRamai(lapangan('a', [80, 100, 100, 80]))], [19, 20]);
  assert.deepEqual([...jamRamai(lapangan('a', [80, 80]))], []);
  assert.deepEqual([...jamRamai(lapangan('a', []))], []);
});

test('pilihan bertahan selama semua jamnya kosong', () => {
  assert.equal(alasanLepas(jadwal(lapangan('a', [8, 8, 8, 8], { 18: 'terisi', 21: 'lewat' })), pilihan), null);
});

test('pilihan dilepas dengan alasannya', () => {
  const dengan = (keadaan) => alasanLepas(jadwal(lapangan('a', [8, 8, 8, 8], keadaan)), pilihan);
  assert.equal(dengan({ 20: 'terisi' }), 'JAM_TERISI');
  assert.equal(dengan({ 19: 'lewat' }), 'JAM_LEWAT');
  assert.equal(alasanLepas(jadwal(lapangan('b', [8, 8, 8, 8])), pilihan), 'JAM_HILANG');
  assert.equal(alasanLepas(jadwal(lapangan('a', [8, 8])), pilihan), 'JAM_HILANG'); // tutup lebih awal
  assert.equal(alasanLepas({ ...jadwal(lapangan('a', [8, 8, 8, 8])), libur: true }, pilihan), 'LIBUR');
});

test('total memakai harga dari server', () => {
  assert.equal(totalPilihan(jadwal(lapangan('a', [80, 80, 100, 100])), pilihan), 180);
  assert.equal(totalPilihan(jadwal(), pilihan), 0);
});

test('token dipakai ulang hanya untuk pesanan yang sama', () => {
  let n = 0;
  const buat = () => `t${++n}`;
  const tanda = tandaPesanan('2026-12-26', pilihan);
  const satu = kunciPesanan([null, null], tanda, buat);
  assert.equal(satu.token, 't1');
  assert.equal(kunciPesanan([null, satu], tandaPesanan('2026-12-26', { ...pilihan }), buat), satu);
  const lain = [
    tandaPesanan('2026-12-27', pilihan),
    tandaPesanan('2026-12-26', { ...pilihan, lapanganId: 'b' }),
    tandaPesanan('2026-12-26', { ...pilihan, mulai: 18 }),
    tandaPesanan('2026-12-26', { ...pilihan, selesai: 22 }),
  ];
  for (const t of lain) assert.notEqual(kunciPesanan([null, satu], t, buat).token, 't1');
});

test('kembali ke pesanan yang belum pasti memakai tokennya lagi, bukan token baru', () => {
  let n = 0;
  const buat = () => `t${++n}`;
  const t1 = tandaPesanan('2026-12-26', pilihan);
  const t2 = tandaPesanan('2026-12-26', { ...pilihan, lapanganId: 'b' });
  const belumPasti = kunciPesanan([null, null], t1, buat); // terkirim, balasannya hilang
  const kedua = kunciPesanan([belumPasti, belumPasti], t2, buat);
  assert.equal(kedua.token, 't2');
  assert.equal(kunciPesanan([belumPasti, kedua], t1, buat), belumPasti);
  assert.equal(n, 2);
});

test('cara bayar lain berarti token lain, dan kembali ke cara semula memakai token semula', () => {
  let n = 0;
  const buat = () => `t${++n}`;
  const tanda = (metode) => tandaPesanan('2026-12-26', pilihan, metode);
  const belumPasti = kunciPesanan([null, null], tanda('online'), buat); // terkirim, balasannya hilang
  const tunai = kunciPesanan([belumPasti, belumPasti], tanda('tempat'), buat);
  assert.equal(tunai.token, 't2');
  assert.equal(kunciPesanan([belumPasti, tunai], tanda('online'), buat), belumPasti);
  assert.equal(tandaPesanan('2026-12-26', pilihan), tanda('tempat'));
  // Jamnya tetap sama, jadi tetap dikenali sebagai pesanan sendiri.
  assert.equal(bertumpuk(tanda('online'), tanda('tempat')), true);
  assert.equal(alasanLepas(jadwal(lapangan('a', [8, 8, 8, 8], { 19: 'terisi', 20: 'terisi' })), pilihan, tanda('online')), 'JAM_SENDIRI');
});

test('pesanan bertumpuk bila lapangan, tanggal, dan jamnya beririsan', () => {
  const satu = tandaPesanan('2026-12-26', { ...pilihan, mulai: 18, selesai: 19 });
  const dengan = (tanggal, ganti) => bertumpuk(satu, tandaPesanan(tanggal, { ...pilihan, ...ganti }));
  assert.equal(dengan('2026-12-26', { mulai: 18, selesai: 20 }), true);
  assert.equal(dengan('2026-12-26', { mulai: 17, selesai: 19 }), true);
  assert.equal(dengan('2026-12-26', { mulai: 19, selesai: 20 }), false); // bersebelahan
  assert.equal(dengan('2026-12-26', { mulai: 9, selesai: 10 }), false);
  assert.equal(dengan('2026-12-26', { lapanganId: 'b', mulai: 18, selesai: 20 }), false);
  assert.equal(dengan('2026-12-27', { mulai: 18, selesai: 20 }), false);
});

test('jam yang terisi oleh pesanan sendiri tidak disebut diambil orang lain', () => {
  const milik = (tanggal, ganti) => tandaPesanan(tanggal, { ...pilihan, ...ganti });
  const alasan = (keadaan, tanda) => alasanLepas(jadwal(lapangan('a', [8, 8, 8, 8], keadaan)), pilihan, tanda); // 19-21
  const sendiri = milik('2026-12-26', { mulai: 18, selesai: 20 });
  assert.equal(alasan({ 18: 'terisi', 19: 'terisi' }, sendiri), 'JAM_SENDIRI');
  assert.equal(alasan({ 19: 'terisi', 20: 'terisi' }, sendiri), 'JAM_TERISI'); // jam 20 diambil orang lain
  assert.equal(alasan({ 20: 'terisi' }, sendiri), 'JAM_TERISI');
  assert.equal(alasan({ 19: 'terisi' }, milik('2026-12-26', { lapanganId: 'b' })), 'JAM_TERISI');
  assert.equal(alasan({ 19: 'terisi' }, milik('2026-12-27', {})), 'JAM_TERISI');
  assert.equal(alasan({ 18: 'terisi' }, sendiri), null);
  const dua = [milik('2026-12-26', { mulai: 19, selesai: 20 }), milik('2026-12-26', { mulai: 20, selesai: 21 })];
  assert.equal(alasanLepas(jadwal(lapangan('a', [8, 8, 8, 8], { 19: 'terisi', 20: 'terisi' })), pilihan, ...dua), 'JAM_SENDIRI');
});
