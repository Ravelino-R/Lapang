import test from 'node:test';
import assert from 'node:assert/strict';
import { hariIni, tambahHari, senin, labelTanggal, sisaDemo } from '../src/lib/waktu.mjs';

test('hari ini mengikuti tanggal di Jakarta', () => {
  assert.equal(hariIni(new Date('2026-12-25T16:59:59Z')), '2026-12-25');
  assert.equal(hariIni(new Date('2026-12-25T18:00:00Z')), '2026-12-26'); // 01.00 di Jakarta
  assert.match(hariIni(), /^\d{4}-\d{2}-\d{2}$/);
});

test('tambah hari melewati akhir bulan dan tahun', () => {
  assert.equal(tambahHari('2026-12-31', 1), '2027-01-01');
  assert.equal(tambahHari('2027-03-01', -1), '2027-02-28');
  assert.equal(tambahHari('2026-12-25', 13), '2027-01-07');
});

test('senin dari minggu berjalan', () => {
  assert.equal(senin('2026-12-27'), '2026-12-21'); // Minggu ikut minggu sebelumnya
  assert.equal(senin('2026-12-21'), '2026-12-21');
  assert.equal(senin('2027-01-02'), '2026-12-28');
});

test('label tanggal pendek', () => {
  assert.equal(labelTanggal('2026-12-26'), 'Sab 26 Des');
  assert.equal(labelTanggal('2027-01-03'), 'Min 3 Jan');
});

test('zona waktu browser tidak mengubah hasil', () => {
  const asal = process.env.TZ;
  try {
    for (const zona of ['America/Los_Angeles', 'Pacific/Kiritimati']) {
      process.env.TZ = zona;
      assert.equal(hariIni(new Date('2026-12-25T18:00:00Z')), '2026-12-26', zona);
      assert.equal(tambahHari('2026-12-31', 1), '2027-01-01', zona);
      assert.equal(senin('2026-12-27'), '2026-12-21', zona);
      assert.equal(labelTanggal('2026-12-26'), 'Sab 26 Des', zona);
    }
  } finally {
    if (asal === undefined) delete process.env.TZ;
    else process.env.TZ = asal;
  }
});

test('sisa waktu demo dalam jam dan menit', () => {
  const sisa = (menit) => sisaDemo(new Date(menit * 6e4).toISOString(), new Date(0));
  assert.equal(sisa(23 * 60 + 59.9), '23 jam 59 menit');
  assert.equal(sisa(120), '2 jam');
  assert.equal(sisa(12), '12 menit');
  assert.equal(sisa(0.5), 'kurang dari 1 menit');
  assert.equal(sisa(0), '');
  assert.equal(sisa(-5), '');
  assert.equal(sisaDemo(null), null); // GOR tetap
});
