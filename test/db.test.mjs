import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { buatDb } from './bantu-db.mjs';
import { rapikanWa } from '../src/lib/teks.mjs';
import { hariIni, senin, tambahHari } from '../src/lib/waktu.mjs';

// Satu database untuk semua tes; tiap tes memakai pengguna dan GOR baru.
const db = await buatDb();
after(() => db.tutup());
const anon = db.sebagai('anon');
const hari = (n) => tambahHari(hariIni(), n);

/** GOR kosong buka 8-23, ramai 20-23, dengan dua lapangan 80.000/100.000. */
async function buatGor(isi = {}) {
  const uid = await db.penggunaBaru();
  const g = { jam_buka: 8, jam_tutup: 23, kedaluwarsa: new Date(Date.now() + 864e5), ...isi };
  const [{ id, kode }] = await db.sql(
    `insert into public.gor (pemilik, nama, jam_buka, jam_tutup, ramai_mulai, ramai_selesai, kedaluwarsa)
     values ($1, 'GOR Uji', $2, $3, 20, 23, $4) returning id, kode`,
    [uid, g.jam_buka, g.jam_tutup, g.kedaluwarsa]);
  const lapangan = await db.sql(
    `insert into public.lapangan (gor_id, nama, urutan, harga_biasa, harga_ramai)
     values ($1, 'Lap 1', 1, 80000, 100000), ($1, 'Lap 2', 2, 80000, 100000) returning id`, [id]);
  return { uid, id, kode, lap1: lapangan[0].id, lap2: lapangan[1].id, pemilik: db.sebagai('authenticated', uid) };
}

const pesan = (gor, isi = {}) =>
  anon.rpc('pesan', {
    p_kode: gor.kode, p_token: randomUUID(), p_lapangan: gor.lap1, p_tanggal: hari(1),
    p_mulai: 19, p_selesai: 21, p_nama: 'Budi Rahasia', p_wa: '081234567890',
    p_metode: 'online', ...isi,
  });
const telepon = (gor, isi = {}) =>
  gor.pemilik.rpc('pesan_telepon', {
    p_lapangan: gor.lap1, p_tanggal: hari(1), p_mulai: 19, p_selesai: 21, p_nama: 'Sari', p_wa: '', ...isi,
  });
const ditolak = (janji, kode) => assert.rejects(janji, (e) => (assert.equal(e.message, kode), true));
const tanpaIzin = (janji) => assert.rejects(janji, /permission denied/);
const barisPesanan = (gor) => db.sql('select * from public.pesanan where gor_id = $1 order by dibuat', [gor.id]);
const idPesanan = async (gor) => (await barisPesanan(gor))[0].id;
/** Pesanan langsung ke tabel, melewati aturan. */
const sisipkan = async (gor, isi = {}) => {
  const p = { tanggal: hari(1), mulai: 10, selesai: 11, total: 80000, lunas: false, status: 'aktif', ...isi };
  return (await db.sql(
    `insert into public.pesanan (gor_id, lapangan_id, tanggal, jam_mulai, jam_selesai, nama, total, asal, lunas, status)
     values ($1, $2, $3, $4, $5, 'Langsung', $6, 'telepon', $7, $8) returning id, token`,
    [gor.id, gor.lap1, p.tanggal, p.mulai, p.selesai, p.total, p.lunas, p.status]))[0];
};

test('jam yang bertumpuk di lapangan sama ditolak', async () => {
  const gor = await buatGor();
  assert.equal((await pesan(gor)).total, 180000);
  await ditolak(pesan(gor, { p_mulai: 20, p_selesai: 22 }), 'JAM_TERISI');
  await ditolak(telepon(gor, { p_mulai: 18, p_selesai: 20 }), 'JAM_TERISI');
  assert.equal((await pesan(gor, { p_mulai: 21, p_selesai: 22 })).total, 100000);
  assert.equal((await pesan(gor, { p_lapangan: gor.lap2, p_mulai: 20, p_selesai: 22 })).total, 200000);
});

test('bentuk pesanan', async () => {
  const gor = await buatGor();
  const p_token = randomUUID();
  const hasil = await pesan(gor, { p_token, p_nama: '  Budi \n Santoso ' });
  const { kode, kode_bayar, sisa_detik, ...isi } = hasil;
  assert.match(kode, /^[A-Z]{6}$/);
  assert.match(gor.kode, /^[a-z]{10}$/);
  assert.deepEqual(isi, {
    gor: 'GOR Uji', gor_kode: gor.kode, lapangan: 'Lap 1', tanggal: hari(1), mulai: 19, selesai: 21,
    nama: 'Budi Santoso', total: 180000, status: 'aktif', lunas: false, bisa_batal: true,
    metode: 'online',
  });
  assert.ok(kode_bayar && sisa_detik > 890);
  assert.partialDeepStrictEqual(await anon.rpc('lihat_pesanan', { p_token }), { kode, kode_bayar, ...isi });
  assert.equal((await barisPesanan(gor))[0].asal, 'online');
});

test('jam pesanan yang dibatalkan bisa dipesan lagi', async () => {
  const gor = await buatGor();
  const p_token = randomUUID();
  await pesan(gor, { p_token });
  const batal = await anon.rpc('batalkan_pesanan', { p_token });
  assert.equal(batal.status, 'batal');
  assert.equal(batal.bisa_batal, false);
  assert.deepEqual(await anon.rpc('batalkan_pesanan', { p_token }), batal); // percobaan ulang aman
  await pesan(gor);
  assert.deepEqual((await barisPesanan(gor)).map((p) => p.status).sort(), ['aktif', 'batal']);
});

test('token yang sama tidak membuat pesanan kedua', async () => {
  const gor = await buatGor();
  const p_token = randomUUID();
  const [a, b] = await Promise.all([pesan(gor, { p_token }), pesan(gor, { p_token })]);
  assert.deepEqual(a, b);
  assert.equal((await barisPesanan(gor)).length, 1);
});

test('token milik GOR lain tidak membuka pesanannya', async () => {
  const [a, b] = [await buatGor(), await buatGor()];
  const p_token = randomUUID();
  await pesan(a, { p_token });
  await ditolak(pesan(b, { p_token }), 'PESANAN_TIDAK_ADA');
  assert.equal((await barisPesanan(b)).length, 0);
});

test('hanya hari ini sampai 13 hari ke depan', async () => {
  const gor = await buatGor();
  for (const n of [-1, 14]) {
    await ditolak(pesan(gor, { p_tanggal: hari(n) }), 'TANGGAL_TIDAK_SAH');
    await ditolak(telepon(gor, { p_tanggal: hari(n) }), 'TANGGAL_TIDAK_SAH');
    await ditolak(anon.rpc('jadwal', { p_kode: gor.kode, p_tanggal: hari(n) }), 'TANGGAL_TIDAK_SAH');
  }
  assert.equal((await pesan(gor, { p_tanggal: hari(13) })).tanggal, hari(13));
  assert.equal((await anon.rpc('jadwal', { p_kode: gor.kode, p_tanggal: hari(13) })).tanggal, hari(13));
});

test('lama dan jam di luar aturan ditolak', async () => {
  const gor = await buatGor();
  const salah = [[10, 15], [10, 10], [12, 10], [7, 9], [22, 24], [-1, 1], [-2147483648, 2147483647]];
  for (const [p_mulai, p_selesai] of salah) await ditolak(pesan(gor, { p_mulai, p_selesai }), 'JAM_TIDAK_SAH');
  assert.equal((await pesan(gor, { p_mulai: 8, p_selesai: 12 })).total, 320000);
});

test('lapangan GOR lain atau yang tidak aktif tidak bisa dipesan', async () => {
  const [a, b] = [await buatGor(), await buatGor()];
  await ditolak(pesan(a, { p_lapangan: b.lap1 }), 'JAM_TIDAK_SAH');
  await a.pemilik.sql('update public.lapangan set aktif = false where id = $1', [a.lap1]);
  await ditolak(pesan(a), 'JAM_TIDAK_SAH');
  await ditolak(telepon(a), 'JAM_TIDAK_SAH');
  const { lapangan } = await anon.rpc('jadwal', { p_kode: a.kode, p_tanggal: hari(1) });
  assert.deepEqual(lapangan.map((l) => l.nama), ['Lap 2']);
});

test('jam yang sudah mulai tidak bisa dipesan', async () => {
  const lewat = async (tanggal, jam, sekarang) =>
    (await db.sql('select public.sudah_lewat($1::date, $2::int, $3::timestamptz) as x', [tanggal, jam, sekarang]))[0].x;
  assert.equal(await lewat('2026-12-26', 19, '2026-12-26T18:59:59+07:00'), false);
  assert.equal(await lewat('2026-12-26', 19, '2026-12-26T19:00:00+07:00'), true);
  assert.equal(await lewat('2026-12-26', 0, '2026-12-25T16:59:59Z'), false); // tengah malam menurut Jakarta
  assert.equal(await lewat('2026-12-26', 0, '2026-12-25T17:00:00Z'), true);

  // Jam 00.00 hari ini selalu sudah mulai, kapan pun tes dijalankan.
  const gor = await buatGor({ jam_buka: 0 });
  const isi = { p_tanggal: hari(0), p_mulai: 0, p_selesai: 1 };
  await ditolak(pesan(gor, isi), 'JAM_LEWAT');
  await ditolak(telepon(gor, isi), 'JAM_LEWAT');
  const { lapangan } = await anon.rpc('jadwal', { p_kode: gor.kode, p_tanggal: hari(0) });
  assert.deepEqual(lapangan[0].jam[0], { jam: 0, harga: 80000, keadaan: 'lewat' });

  const { token } = await sisipkan(gor, { tanggal: hari(0), mulai: 0, selesai: 1 });
  assert.equal((await anon.rpc('lihat_pesanan', { p_token: token })).bisa_batal, false);
  await ditolak(anon.rpc('batalkan_pesanan', { p_token: token }), 'TIDAK_BISA_BATAL');
});

test('jadwal memuat harga dan keadaan tiap jam', async () => {
  const gor = await buatGor();
  await pesan(gor);
  const { lapangan, ...isi } = await anon.rpc('jadwal', { p_kode: gor.kode, p_tanggal: hari(1) });
  assert.deepEqual(isi, { nama: 'GOR Uji', tanggal: hari(1), libur: false, bayar_online: true, jam_buka: 8, jam_tutup: 23 });
  assert.deepEqual(lapangan.map((l) => [l.id, l.nama, l.jam.length]), [[gor.lap1, 'Lap 1', 15], [gor.lap2, 'Lap 2', 15]]);
  assert.deepEqual(lapangan[0].jam.slice(10, 14), [
    { jam: 18, harga: 80000, keadaan: 'kosong' },
    { jam: 19, harga: 80000, keadaan: 'terisi' },
    { jam: 20, harga: 100000, keadaan: 'terisi' },
    { jam: 21, harga: 100000, keadaan: 'kosong' },
  ]);
  assert.ok(lapangan[1].jam.every((j) => j.keadaan === 'kosong'));
});

test('jam terisi hanya di tanggalnya dan kosong lagi setelah batal', async () => {
  const gor = await buatGor();
  const p_token = randomUUID();
  await pesan(gor, { p_token });
  const keadaan = async (n) => {
    const { lapangan } = await anon.rpc('jadwal', { p_kode: gor.kode, p_tanggal: hari(n) });
    return lapangan[0].jam.find((j) => j.jam === 19).keadaan;
  };
  assert.equal(await keadaan(1), 'terisi');
  assert.equal(await keadaan(2), 'kosong');
  await anon.rpc('batalkan_pesanan', { p_token });
  assert.equal(await keadaan(1), 'kosong');
});

test('hari libur menolak pesanan baru tanpa menghapus yang lama', async () => {
  const gor = await buatGor();
  await pesan(gor);
  await gor.pemilik.sql('insert into public.libur (gor_id, tanggal) values ($1, $2)', [gor.id, hari(1)]);
  await ditolak(pesan(gor, { p_mulai: 10, p_selesai: 11 }), 'LIBUR');
  await ditolak(telepon(gor, { p_mulai: 10, p_selesai: 11 }), 'LIBUR');
  assert.equal((await anon.rpc('jadwal', { p_kode: gor.kode, p_tanggal: hari(1) })).libur, true);
  assert.equal((await barisPesanan(gor))[0].status, 'aktif');
  await gor.pemilik.sql('delete from public.libur where gor_id = $1', [gor.id]);
  await pesan(gor, { p_mulai: 10, p_selesai: 11 });
});

test('nama dan nomor WhatsApp diperiksa', async () => {
  const gor = await buatGor();
  for (const p_nama of [' ', ' A ', '\u00a0\u00a0\u00a0', 'x'.repeat(61)]) await ditolak(pesan(gor, { p_nama }), 'NAMA_TIDAK_SAH');
  await ditolak(pesan(gor, { p_wa: '123' }), 'WA_TIDAK_SAH');
  await ditolak(pesan(gor, { p_wa: '' }), 'WA_TIDAK_SAH');
  await ditolak(telepon(gor, { p_wa: '123' }), 'WA_TIDAK_SAH');
  await pesan(gor, { p_wa: '+62 812-3456-7890' });
  assert.equal((await barisPesanan(gor))[0].wa, '6281234567890');
});

test('nomor dirapikan sama seperti di browser', async () => {
  const contoh = ['0812 3456 7890', '+62 812-3456-7890', '6281234567890', '(0812) 3456.7890', '\u00a00812\u00a03456\u202f7890\ufeff',
    '\t081234567\n', '081234567', '0812345678901', '08123456', '08123456789012', '0212345678', '++6281234567890', '0+81234567890',
    '0812abc34567890', '081234567890\n1', '\u0660812345678', '', ' ', 'abc'];
  for (const t of contoh) assert.equal(await db.rpc('rapikan_wa', { p_teks: t }), rapikanWa(t), JSON.stringify(t));
});

test('pesanan telepon boleh tanpa nomor', async () => {
  const gor = await buatGor();
  assert.equal((await telepon(gor)).total, 180000);
  await telepon(gor, { p_mulai: 10, p_selesai: 11, p_wa: null });
  await telepon(gor, { p_mulai: 12, p_selesai: 13, p_wa: '0812 3456 7890' });
  assert.deepEqual((await barisPesanan(gor)).map((p) => [p.asal, p.wa]),
    [['telepon', null], ['telepon', null], ['telepon', '6281234567890']]);
});

test('GOR kedaluwarsa tidak bisa dibuka atau dipesan', async () => {
  const gor = await buatGor({ kedaluwarsa: new Date(Date.now() - 1000) });
  await ditolak(anon.rpc('jadwal', { p_kode: gor.kode, p_tanggal: hari(1) }), 'GOR_TIDAK_ADA');
  await ditolak(pesan(gor), 'GOR_TIDAK_ADA');
  await ditolak(telepon(gor), 'GOR_TIDAK_ADA');
  await ditolak(anon.rpc('jadwal', { p_kode: 'tidakada', p_tanggal: hari(1) }), 'GOR_TIDAK_ADA');
});

test('pemilik tidak bisa mengelola GOR yang kedaluwarsa', async () => {
  const [gor, lain] = [await buatGor({ kedaluwarsa: new Date(Date.now() - 1000) }), await buatGor()];
  const { id } = await sisipkan(gor);
  await ditolak(gor.pemilik.rpc('ringkasan', { p_senin: senin(hariIni()) }), 'GOR_TIDAK_ADA');
  await ditolak(gor.pemilik.rpc('ubah_pesanan', { p_id: id, p_aksi: 'batal' }), 'GOR_TIDAK_ADA');
  await ditolak(lain.pemilik.rpc('ubah_pesanan', { p_id: id, p_aksi: 'batal' }), 'BUKAN_PEMILIK');
  assert.equal((await barisPesanan(gor))[0].status, 'aktif');
});

test('pemilik GOR tetap bisa mengelola pesanannya', async () => {
  const gor = await buatGor({ kedaluwarsa: null });
  const p_senin = senin(hariIni());
  const { id } = await sisipkan(gor, { tanggal: p_senin });
  await gor.pemilik.rpc('ubah_pesanan', { p_id: id, p_aksi: 'lunas' });
  assert.equal((await barisPesanan(gor))[0].lunas, true);
  assert.partialDeepStrictEqual(await gor.pemilik.rpc('ringkasan', { p_senin }), { pendapatan: 80000, jumlah: 1 });
});

test('GOR contoh menerima paling banyak 200 pesanan', async () => {
  const isi = (gor, n) => db.sql(
    `insert into public.pesanan (gor_id, lapangan_id, tanggal, jam_mulai, jam_selesai, nama, total, asal, status)
     select $1, $2, $3, 10, 11, 'Isi', 0, 'telepon', 'batal' from generate_series(1, $4::int)`, [gor.id, gor.lap1, hari(1), n]);
  const gor = await buatGor();
  await isi(gor, 199);
  await pesan(gor); // ke-200
  await ditolak(pesan(gor, { p_mulai: 10, p_selesai: 11 }), 'PENUH');
  await ditolak(telepon(gor, { p_mulai: 10, p_selesai: 11 }), 'PENUH');

  const tetap = await buatGor({ kedaluwarsa: null });
  await isi(tetap, 200);
  await pesan(tetap, { p_metode: 'tempat' });
});

test('pengunjung tidak bisa membaca tabel, dan jadwal tidak memuat data pemesan', async () => {
  const gor = await buatGor();
  await pesan(gor);
  for (const tabel of ['gor', 'lapangan', 'libur', 'pesanan']) await tanpaIzin(anon.sql(`select * from public.${tabel}`));
  const teks = JSON.stringify(await anon.rpc('jadwal', { p_kode: gor.kode, p_tanggal: hari(1) }));
  assert.doesNotMatch(teks, /Budi|812345/);
});

test('pemilik hanya melihat dan mengubah miliknya', async () => {
  const [a, b] = [await buatGor(), await buatGor()];
  await pesan(a);
  await pesan(b);
  await db.sql('insert into public.libur values ($1, $3), ($2, $3)', [a.id, b.id, hari(5)]);
  for (const [tabel, kolom, jumlah] of [['gor', 'id', 1], ['lapangan', 'gor_id', 2], ['libur', 'gor_id', 1], ['pesanan', 'gor_id', 1]]) {
    const baris = await a.pemilik.sql(`select ${kolom} as gor from public.${tabel}`);
    assert.deepEqual(baris.map((x) => x.gor), Array(jumlah).fill(a.id), tabel);
  }

  await ditolak(a.pemilik.rpc('ubah_pesanan', { p_id: await idPesanan(b), p_aksi: 'batal' }), 'BUKAN_PEMILIK');
  await ditolak(telepon(a, { p_lapangan: b.lap1 }), 'BUKAN_PEMILIK');
  assert.deepEqual(await a.pemilik.sql(`update public.gor set nama = 'Diambil' where id = $1 returning id`, [b.id]), []);
  assert.deepEqual(await a.pemilik.sql('update public.lapangan set harga_biasa = 0 where gor_id = $1 returning id', [b.id]), []);
  assert.deepEqual(await a.pemilik.sql('delete from public.libur where gor_id = $1 returning tanggal', [b.id]), []);
  await assert.rejects(a.pemilik.sql('insert into public.libur values ($1, $2)', [b.id, hari(6)]), /row-level security/);
  assert.equal((await barisPesanan(b))[0].status, 'aktif');
});

test('pemilik hanya bisa mengubah kolom yang diizinkan', async () => {
  const gor = await buatGor();
  await gor.pemilik.sql(`update public.gor set nama = 'Baru', jam_buka = 9, jam_tutup = 22, ramai_mulai = 18, ramai_selesai = 21`);
  await gor.pemilik.sql(`update public.lapangan set nama = 'Utama', harga_biasa = 1, harga_ramai = 2, aktif = true`);
  for (const q of [
    'update public.gor set kedaluwarsa = null', `update public.gor set kode = 'x'`, 'update public.gor set pemilik = pemilik',
    'update public.lapangan set gor_id = gor_id', 'update public.pesanan set total = 0', 'update public.libur set tanggal = tanggal',
    `insert into public.gor (pemilik, nama) values (gen_random_uuid(), 'x')`, 'insert into public.lapangan default values',
    'insert into public.pesanan default values', 'delete from public.gor', 'delete from public.lapangan', 'delete from public.pesanan',
    'truncate public.libur',
  ]) await tanpaIzin(gor.pemilik.sql(q));
  await assert.rejects(gor.pemilik.sql('update public.gor set jam_buka = 22'), /check constraint/);
  await assert.rejects(gor.pemilik.sql('update public.lapangan set harga_biasa = -1'), /check constraint/);
});

test('pesanan lunas hanya bisa dibatalkan pemilik', async () => {
  const gor = await buatGor();
  const p_token = randomUUID();
  await pesan(gor, { p_token });
  const p_id = await idPesanan(gor);
  const ubah = (p_aksi) => gor.pemilik.rpc('ubah_pesanan', { p_id, p_aksi });
  const lihat = () => anon.rpc('lihat_pesanan', { p_token });

  await ubah('lunas');
  assert.partialDeepStrictEqual(await lihat(), { lunas: true, bisa_batal: false });
  await ditolak(anon.rpc('batalkan_pesanan', { p_token }), 'TIDAK_BISA_BATAL');
  await ubah('belum_lunas');
  assert.partialDeepStrictEqual(await lihat(), { lunas: false, bisa_batal: true });
  await ubah('lunas');
  await ubah('batal');
  assert.equal((await lihat()).status, 'batal');
});

test('total pesanan lama tetap saat harga naik', async () => {
  const gor = await buatGor();
  const p_token = randomUUID();
  await pesan(gor, { p_token });
  await gor.pemilik.sql('update public.lapangan set harga_biasa = 90000, harga_ramai = 120000');
  assert.equal((await anon.rpc('lihat_pesanan', { p_token })).total, 180000);
  assert.equal((await pesan(gor, { p_lapangan: gor.lap2 })).total, 210000);
});

test('ringkasan menghitung pendapatan dari yang lunas dan aktif saja', async () => {
  const gor = await buatGor();
  const p_senin = senin(hariIni());
  await sisipkan(gor, { tanggal: p_senin, mulai: 19, selesai: 21, total: 180000, lunas: true });
  await sisipkan(gor, { tanggal: tambahHari(p_senin, 6), mulai: 20, selesai: 21, total: 100000 });
  await sisipkan(gor, { tanggal: p_senin, mulai: 10, selesai: 11, lunas: true, status: 'batal' });
  await sisipkan(gor, { tanggal: tambahHari(p_senin, -1), lunas: true });
  await sisipkan(gor, { tanggal: tambahHari(p_senin, 7), lunas: true });
  const hasil = await gor.pemilik.rpc('ringkasan', { p_senin });
  assert.equal(hasil.pendapatan, 180000);
  assert.equal(hasil.jumlah, 2);
  assert.deepEqual(hasil.per_jam.map((x) => x.jam), Array.from({ length: 15 }, (_, i) => i + 8));
  assert.deepEqual(hasil.per_jam.filter((x) => x.terpesan), [{ jam: 19, terpesan: 1 }, { jam: 20, terpesan: 2 }]);

  assert.equal((await (await buatGor()).pemilik.rpc('ringkasan', { p_senin })).pendapatan, 0);
  await ditolak(gor.pemilik.rpc('ringkasan', { p_senin: tambahHari(p_senin, 1) }), 'TANGGAL_TIDAK_SAH');
  await ditolak(db.sebagai('authenticated', await db.penggunaBaru()).rpc('ringkasan', { p_senin }), 'BUKAN_PEMILIK');
});

test('ringkasan tetap memuat pesanan di luar jam buka yang baru', async () => {
  const gor = await buatGor();
  const p_senin = senin(hariIni());
  await sisipkan(gor, { tanggal: p_senin, mulai: 8, selesai: 9 });
  await sisipkan(gor, { tanggal: p_senin, mulai: 21, selesai: 23 });
  await gor.pemilik.sql('update public.gor set jam_buka = 10, jam_tutup = 20');
  const { jumlah, per_jam } = await gor.pemilik.rpc('ringkasan', { p_senin });
  assert.equal(jumlah, 2);
  assert.deepEqual(per_jam.map((x) => x.jam), Array.from({ length: 15 }, (_, i) => i + 8));
  assert.deepEqual(per_jam.filter((x) => x.terpesan).map((x) => x.jam), [8, 21, 22]);
});

test('buat_demo membuat satu GOR berisi contoh', async () => {
  const uid = await db.penggunaBaru();
  const saya = db.sebagai('authenticated', uid);
  const [kode, lagi] = await Promise.all([saya.rpc('buat_demo'), saya.rpc('buat_demo')]);
  assert.equal(kode, lagi);

  const [gor] = await saya.sql('select * from public.gor');
  assert.partialDeepStrictEqual(gor, { kode, nama: 'GOR Contoh', jam_buka: 8, jam_tutup: 23, ramai_mulai: 20, ramai_selesai: 23 });
  assert.ok(Math.abs(gor.kedaluwarsa - Date.now() - 864e5) < 60_000);
  const lapangan = await saya.sql('select harga_biasa, harga_ramai from public.lapangan');
  assert.deepEqual(lapangan, Array(3).fill({ harga_biasa: 80000, harga_ramai: 100000 }));

  const pesanan = await saya.sql('select *, tanggal::text as tgl from public.pesanan');
  const awal = senin(hariIni());
  assert.equal(pesanan.length, 12);
  assert.deepEqual([...new Set(pesanan.map((p) => p.tgl))].sort(), Array.from({ length: 7 }, (_, i) => tambahHari(awal, i)));
  assert.ok(pesanan.every((p) => /^6280000000\d\d$/.test(p.wa)));
  assert.ok(pesanan.some((p) => p.lunas) && pesanan.some((p) => !p.lunas));
  for (const p of pesanan) {
    const ramai = Math.max(0, p.jam_selesai - Math.max(p.jam_mulai, 20));
    assert.equal(Number(p.total), (p.jam_selesai - p.jam_mulai) * 80000 + ramai * 20000);
  }
});

test('buat_demo mengganti GOR sendiri yang kedaluwarsa', async () => {
  const uid = await db.penggunaBaru();
  const saya = db.sebagai('authenticated', uid);
  const lama = await saya.rpc('buat_demo');
  await db.sql(`update public.gor set kedaluwarsa = now() - interval '1 second' where kode = $1`, [lama]);
  const baru = await saya.rpc('buat_demo');
  assert.notEqual(baru, lama);
  assert.deepEqual(await db.sql('select kode from public.gor where pemilik = $1', [uid]), [{ kode: baru }]);
});

test('buat_demo butuh pengguna yang masih ada', async () => {
  for (const uid of ['', randomUUID()]) await ditolak(db.sebagai('authenticated', uid).rpc('buat_demo'), 'BUKAN_PEMILIK');
});

test('siaran hanya memuat tanggal', async () => {
  const gor = await buatGor();
  await db.sql('delete from realtime.terkirim');
  const siaran = async () => {
    const baris = await db.sql('select * from realtime.terkirim');
    await db.sql('delete from realtime.terkirim');
    assert.ok(baris.every((s) => s.event === 'berubah' && s.topic === `gor:${gor.kode}` && s.private === false));
    return baris.map((s) => s.payload);
  };
  const p_token = randomUUID();
  const satu = [{ tanggal: hari(1) }];
  await pesan(gor, { p_token });
  assert.deepEqual(await siaran(), satu);
  await anon.rpc('batalkan_pesanan', { p_token });
  assert.deepEqual(await siaran(), satu);
  await gor.pemilik.sql('insert into public.libur values ($1, $2)', [gor.id, hari(1)]);
  assert.deepEqual(await siaran(), satu);
  await gor.pemilik.sql('delete from public.libur');
  assert.deepEqual(await siaran(), satu);
  await gor.pemilik.sql(`update public.lapangan set nama = 'Rahasia' where id = $1`, [gor.lap1]);
  assert.deepEqual(await siaran(), [{}]);
  await gor.pemilik.sql(`update public.gor set nama = 'Rahasia'`);
  assert.deepEqual(await siaran(), [{}]);
});

test('hapus_demo membuang pengguna anonim yang sudah lewat sehari', async () => {
  await db.sql(`delete from auth.users`);
  const berumur = async (gor, jam) => {
    await db.sql(`update auth.users set created_at = now() - $2::int * interval '1 hour' where id = $1`, [gor.uid, jam]);
    return gor;
  };
  const habis = new Date(Date.now() - 36e5);
  const tua = await berumur(await buatGor({ kedaluwarsa: habis }), 25);
  await sisipkan(tua);
  await db.sql('insert into public.libur values ($1, $2)', [tua.id, hari(1)]);
  const muda = await berumur(await buatGor(), 23);
  const diperbarui = await berumur(await buatGor(), 25); // GOR-nya dibuat ulang dan masih berlaku
  const email = await berumur(await buatGor({ kedaluwarsa: null }), 25);
  await db.sql(`update auth.users set is_anonymous = false, email = 'pemilik@contoh.test' where id = $1`, [email.uid]);
  await db.sql(`update auth.users set created_at = now() - interval '25 hours' where id = $1`, [await db.penggunaBaru()]); // tanpa GOR

  assert.equal(await db.rpc('hapus_demo'), 2);
  const sisa = (await db.sql('select id from auth.users')).map((x) => x.id);
  assert.deepEqual(sisa.sort(), [muda.uid, diperbarui.uid, email.uid].sort());
  for (const tabel of ['lapangan', 'libur', 'pesanan'])
    assert.deepEqual(await db.sql(`select * from public.${tabel} where gor_id = $1`, [tua.id]), [], tabel);
  assert.equal(await db.rpc('hapus_demo'), 0);
});

test('hapus_demo membuang GOR contoh milik akun email, tanpa akunnya dan tanpa GOR tetap', async () => {
  const habis = await buatGor({ kedaluwarsa: new Date(Date.now() - 1000) });
  const [berlaku, tetap] = [await buatGor(), await buatGor({ kedaluwarsa: null })];
  const uid = [habis, berlaku, tetap].map((g) => g.uid);
  await db.sql('update auth.users set is_anonymous = false where id = any ($1)', [uid]);
  await sisipkan(habis);
  await db.sql('insert into public.libur values ($1, $2)', [habis.id, hari(1)]);

  assert.equal(await db.rpc('hapus_demo'), 0);
  assert.deepEqual((await db.sql('select id from public.gor where pemilik = any ($1)', [uid])).map((g) => g.id).sort(), [berlaku.id, tetap.id].sort());
  assert.equal((await db.sql('select from auth.users where id = any ($1)', [uid])).length, 3);
  for (const tabel of ['lapangan', 'libur', 'pesanan'])
    assert.deepEqual(await db.sql(`select * from public.${tabel} where gor_id = $1`, [habis.id]), [], tabel);
});

test('hari libur hanya bisa ditambah dari hari ini sampai 366 hari ke depan', async () => {
  const gor = await buatGor();
  const tambah = (tanggal) => gor.pemilik.sql('insert into public.libur values ($1, $2) on conflict do nothing', [gor.id, tanggal]);
  const isi = async () => (await db.sql('select tanggal::text from public.libur where gor_id = $1 order by 1', [gor.id])).map((l) => l.tanggal);
  for (const t of [hari(-1), hari(367), '-infinity', 'infinity']) await assert.rejects(tambah(t), /row-level security/, t);
  await tambah(hari(0));
  await tambah(hari(366));
  await tambah(hari(366)); // diulang seperti dari situs
  assert.deepEqual(await isi(), [hari(0), hari(366)]);

  await db.sql('delete from realtime.terkirim');
  const banyak = (sampai) => gor.pemilik.sql(
    `insert into public.libur select $1, $2::date + n from generate_series(0, $3::int) n on conflict do nothing`, [gor.id, hari(0), sampai]);
  await assert.rejects(banyak(50_000), /row-level security/);
  assert.deepEqual(await isi(), [hari(0), hari(366)]);
  assert.deepEqual(await db.sql('select * from realtime.terkirim'), []);
  await banyak(366);
  assert.equal((await isi()).length, 367);

  await db.sql('insert into public.libur values ($1, $2)', [gor.id, hari(-30)]); // tersisa dari bulan lalu
  assert.equal((await gor.pemilik.sql('delete from public.libur where tanggal = $1 returning tanggal', [hari(-30)])).length, 1);
});

test('0005 bisa dijalankan ulang tanpa mengubah izin', async () => {
  const izin = () => db.sql(`select proacl::text, proconfig, prosecdef from pg_proc where oid = 'public.hapus_demo()'::regprocedure`);
  const lama = await buatDb(['0001_tabel.sql', '0002_fungsi.sql', '0004_bayar.sql']);
  const [sebelum] = await lama.sql(`select proacl::text, proconfig, prosecdef from pg_proc where oid = 'public.hapus_demo()'::regprocedure`);
  await lama.tutup();
  await db.pasang('0005_batas_demo.sql');
  assert.deepEqual(await izin(), [sebelum]);
  assert.equal((await db.sql(`select from pg_policies where tablename = 'libur'`)).length, 2);
});

test('argumen kosong memberi kode galat', async () => {
  const gor = await buatGor();
  const kode = {
    p_kode: 'GOR_TIDAK_ADA', p_token: 'PESANAN_TIDAK_ADA', p_lapangan: 'JAM_TIDAK_SAH', p_tanggal: 'TANGGAL_TIDAK_SAH',
    p_mulai: 'JAM_TIDAK_SAH', p_selesai: 'JAM_TIDAK_SAH', p_nama: 'NAMA_TIDAK_SAH', p_wa: 'WA_TIDAK_SAH',
  };
  for (const [arg, galat] of Object.entries(kode)) await ditolak(pesan(gor, { [arg]: null }), galat);
  for (const arg of ['p_tanggal', 'p_mulai', 'p_selesai', 'p_nama']) await ditolak(telepon(gor, { [arg]: null }), kode[arg]);
  await ditolak(telepon(gor, { p_lapangan: null }), 'BUKAN_PEMILIK');
  await ditolak(anon.rpc('jadwal', { p_kode: null, p_tanggal: hari(1) }), 'GOR_TIDAK_ADA');
  await ditolak(anon.rpc('jadwal', { p_kode: gor.kode, p_tanggal: null }), 'TANGGAL_TIDAK_SAH');
  for (const p_token of [null, randomUUID()]) {
    await ditolak(anon.rpc('lihat_pesanan', { p_token }), 'PESANAN_TIDAK_ADA');
    await ditolak(anon.rpc('batalkan_pesanan', { p_token }), 'PESANAN_TIDAK_ADA');
  }
  await ditolak(gor.pemilik.rpc('ringkasan', { p_senin: null }), 'TANGGAL_TIDAK_SAH');
  await pesan(gor);
  await ditolak(gor.pemilik.rpc('ubah_pesanan', { p_id: null, p_aksi: 'batal' }), 'BUKAN_PEMILIK');
  for (const p_aksi of [null, 'hapus'])
    await ditolak(gor.pemilik.rpc('ubah_pesanan', { p_id: await idPesanan(gor), p_aksi }), 'AKSI_TIDAK_SAH');
  assert.equal((await barisPesanan(gor)).length, 1);
});

test('hanya fungsi yang disebut di rancangan yang bisa dipanggil', async () => {
  const boleh = async (peran) =>
    (await db.sql(
      `select proname from pg_proc where pronamespace = 'public'::regnamespace and has_function_privilege($1, oid, 'execute') order by proname`,
      [peran])).map((f) => f.proname);
  const umum = ['batalkan_pesanan', 'bayar_simulasi', 'jadwal', 'lihat_bayar', 'lihat_pesanan', 'pesan'];
  assert.deepEqual(await boleh('anon'), umum);
  assert.deepEqual(await boleh('authenticated'), [...umum, 'buat_demo', 'pesan_telepon', 'ringkasan', 'ubah_pesanan'].sort());
  await tanpaIzin(db.sebagai('authenticated', await db.penggunaBaru()).rpc('hapus_demo'));
});

test('semua tabel memakai RLS dan semua fungsi mengunci search_path', async () => {
  assert.deepEqual(await db.sql(`select relname from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r' and not relrowsecurity`), []);
  assert.deepEqual(await db.sql(
    `select proname from pg_proc where pronamespace = 'public'::regnamespace and not coalesce('search_path=""' = any (proconfig), false)`), []);
});
