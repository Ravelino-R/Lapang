import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { buatDb } from './bantu-db.mjs';
import { hariIni, senin, tambahHari } from '../src/lib/waktu.mjs';

const db = await buatDb();
after(() => db.tutup());
const anon = db.sebagai('anon');
const besok = tambahHari(hariIni(), 1);

async function buatGor(kedaluwarsa = new Date(Date.now() + 864e5)) {
  const uid = await db.penggunaBaru();
  const [{ id, kode }] = await db.sql(
    `insert into public.gor (pemilik, nama, jam_buka, jam_tutup, ramai_mulai, ramai_selesai, kedaluwarsa)
     values ($1, 'GOR Uji', 8, 23, 20, 23, $2) returning id, kode`, [uid, kedaluwarsa]);
  const [lap] = await db.sql(
    `insert into public.lapangan (gor_id, nama, urutan, harga_biasa, harga_ramai) values ($1, 'Lap 1', 1, 80000, 100000) returning id`, [id]);
  return { uid, id, kode, lap: lap.id, pemilik: db.sebagai('authenticated', uid) };
}

const pesan = (gor, isi = {}) =>
  anon.rpc('pesan', {
    p_kode: gor.kode, p_token: randomUUID(), p_lapangan: gor.lap, p_tanggal: besok, p_mulai: 19, p_selesai: 21,
    p_nama: 'Budi Rahasia', p_wa: '081234567890', p_metode: 'online', ...isi,
  });
const lihat = (p_token) => anon.rpc('lihat_pesanan', { p_token });
const batalkan = (p_token) => anon.rpc('batalkan_pesanan', { p_token });
const lihatBayar = (p_kode) => anon.rpc('lihat_bayar', { p_kode });
const bayar = (p_kode) => anon.rpc('bayar_simulasi', { p_kode });
const jadwal = (gor, p_tanggal = besok) => anon.rpc('jadwal', { p_kode: gor.kode, p_tanggal });
const keadaanJam = async (gor, jam) => (await jadwal(gor)).lapangan[0].jam.find((j) => j.jam === jam).keadaan;
const ditolak = (janji, kode) => assert.rejects(janji, (e) => (assert.equal(e.message, kode), true));
const baris = async (token) => (await db.sql('select * from public.pesanan where token = $1', [token]))[0];
/** Memundurkan batas bayar tanpa menyentuh yang lain. */
const lewatkan = (token, detik = 1) =>
  db.sql(`update public.pesanan set batas_bayar = now() - $2::int * interval '1 second' where token = $1`, [token, detik]);

/** Pesanan online yang menunggu, beserta tokennya dan aksi pemiliknya. */
async function siapkan() {
  const gor = await buatGor();
  const token = randomUUID();
  const { kode_bayar: kode } = await pesan(gor, { p_token: token });
  const id = (await baris(token)).id;
  return { gor, token, kode, ubah: (p_aksi) => gor.pemilik.rpc('ubah_pesanan', { p_id: id, p_aksi }) };
}

test('pesanan online menahan jam 15 menit dan punya kode bayar sendiri', async () => {
  const gor = await buatGor();
  const p_token = randomUUID();
  const p = await pesan(gor, { p_token });
  assert.partialDeepStrictEqual(p, { metode: 'online', status: 'aktif', lunas: false, bisa_batal: true });
  assert.ok(p.sisa_detik > 890 && p.sisa_detik <= 900, String(p.sisa_detik));
  assert.match(p.kode_bayar, /^[\da-f-]{36}$/);
  assert.notEqual(p.kode_bayar, p_token);
  assert.equal(await keadaanJam(gor, 19), 'terisi');
  await ditolak(pesan(gor), 'JAM_TERISI');
  const [{ tepat }] = await db.sql(`select batas_bayar = dibuat + interval '15 minutes' as tepat from public.pesanan where token = $1`, [p_token]);
  assert.ok(tepat);
});

test('di GOR contoh pemesan harus membayar dulu; pesanan telepon tetap dibayar di tempat', async () => {
  const gor = await buatGor();
  const isi = { p_lapangan: gor.lap, p_tanggal: besok, p_nama: 'Sari', p_wa: '081234567890' };
  await ditolak(anon.rpc('pesan', { ...isi, p_kode: gor.kode, p_token: randomUUID(), p_mulai: 9, p_selesai: 10 }), 'METODE_TIDAK_SAH');
  await ditolak(pesan(gor, { p_metode: 'tempat' }), 'METODE_TIDAK_SAH');
  assert.equal(await keadaanJam(gor, 19), 'kosong');
  const telepon = await gor.pemilik.rpc('pesan_telepon', { ...isi, p_mulai: 10, p_selesai: 11 });
  assert.partialDeepStrictEqual(telepon, { metode: 'tempat', kode_bayar: null, sisa_detik: null, bisa_batal: true });
  assert.equal((await db.sql(`select count(*)::int as n from pg_proc where proname = 'pesan' and pronamespace = 'public'::regnamespace`))[0].n, 1);
});

test('bayar online hanya ada di GOR contoh', async () => {
  const [contoh, tetap] = [await buatGor(), await buatGor(null)];
  assert.equal((await jadwal(contoh)).bayar_online, true);
  assert.equal((await jadwal(tetap)).bayar_online, false);
  await ditolak(pesan(tetap), 'BAYAR_ONLINE_TIDAK_ADA');
  assert.equal((await pesan(tetap, { p_metode: 'tempat' })).metode, 'tempat');
  for (const p_metode of [null, 'kartu']) await ditolak(pesan(contoh, { p_metode }), 'METODE_TIDAK_SAH');

  // GOR contoh yang dijadikan tetap selagi ada pesanan yang menunggu.
  const { gor, kode } = await siapkan();
  await db.sql('update public.gor set kedaluwarsa = null where id = $1', [gor.id]);
  await ditolak(bayar(kode), 'BAYAR_ONLINE_TIDAK_ADA');
});

test('lihat_bayar tidak memuat data pemesan', async () => {
  const { token, kode } = await siapkan();
  const { sisa_detik, ...isi } = await lihatBayar(kode);
  assert.deepEqual(isi, { gor: 'GOR Uji', lapangan: 'Lap 1', tanggal: besok, mulai: 19, selesai: 21, total: 180000, keadaan: 'menunggu' });
  assert.ok(sisa_detik > 890 && sisa_detik <= 900);
  for (const k of [null, randomUUID(), token]) {
    await ditolak(lihatBayar(k), 'BAYAR_TIDAK_ADA');
    await ditolak(bayar(k), 'BAYAR_TIDAK_ADA');
  }
  await ditolak(lihat(kode), 'PESANAN_TIDAK_ADA');
  await ditolak(batalkan(kode), 'PESANAN_TIDAK_ADA');
});

test('membayar melunasi sekali, dan mengulanginya aman', async () => {
  const { gor, token, kode } = await siapkan();
  await db.sql('delete from realtime.terkirim');
  const [a, b] = await Promise.all([bayar(kode), bayar(kode)]);
  assert.partialDeepStrictEqual(a, { keadaan: 'lunas', sisa_detik: null });
  assert.deepEqual(a, b);
  assert.deepEqual(await lihatBayar(kode), a);
  assert.deepEqual(await db.sql('select payload, topic from realtime.terkirim'), [{ payload: { tanggal: besok }, topic: `gor:${gor.kode}` }]);
  assert.partialDeepStrictEqual(await lihat(token), { status: 'aktif', lunas: true, metode: 'online', kode_bayar: kode, sisa_detik: null, bisa_batal: false });
  await ditolak(batalkan(token), 'TIDAK_BISA_BATAL');
});

test('pesanan yang sudah lunas online tidak pernah habis', async () => {
  const { token, kode } = await siapkan();
  await bayar(kode);
  assert.equal((await baris(token)).batas_bayar, null);
  await assert.rejects(lewatkan(token), /batas_bayar_sah/); // tabelnya sendiri menolak
});

test('jam yang habis batas bayarnya langsung bisa dipesan, tanpa ada yang membaca dulu', async () => {
  const { gor, token, kode } = await siapkan();
  await lewatkan(token, 0);
  const baru = await pesan(gor, { p_mulai: 20, p_selesai: 22 });
  assert.equal(baru.status, 'aktif');
  assert.partialDeepStrictEqual(await lihat(token), { status: 'batal', sisa_detik: 0, bisa_batal: false });
  await ditolak(bayar(kode), 'BAYAR_HABIS');
  assert.partialDeepStrictEqual(await lihatBayar(kode), { keadaan: 'habis', sisa_detik: 0 });
  assert.equal(await keadaanJam(gor, 19), 'kosong');
  assert.equal(await keadaanJam(gor, 21), 'terisi');
});

test('pesanan telepon juga melepas jam yang habis', async () => {
  const { gor, token } = await siapkan();
  await lewatkan(token);
  await gor.pemilik.rpc('pesan_telepon', { p_lapangan: gor.lap, p_tanggal: besok, p_mulai: 19, p_selesai: 21, p_nama: 'Sari', p_wa: '' });
  assert.equal((await baris(token)).status, 'batal');
});

test('sebelum batas, jamnya masih tertahan dan masih bisa dibayar', async () => {
  const { gor, token, kode } = await siapkan();
  await db.sql(`update public.pesanan set batas_bayar = now() + interval '5 seconds' where token = $1`, [token]);
  await ditolak(pesan(gor), 'JAM_TERISI');
  const { sisa_detik } = await lihatBayar(kode);
  assert.ok(sisa_detik >= 1 && sisa_detik <= 5);
  assert.equal((await bayar(kode)).keadaan, 'lunas');
});

test('membayar setelah batas ditolak walau barisnya belum dilepas', async () => {
  const { token, kode } = await siapkan();
  await lewatkan(token);
  await ditolak(bayar(kode), 'BAYAR_HABIS');
  assert.equal((await baris(token)).lunas, false);
});

for (const [nama, baca] of [
  ['jadwal', ({ gor }) => jadwal(gor, hariIni())], // juga dari tanggal lain
  ['lihat_pesanan', ({ token }) => lihat(token)],
  ['lihat_bayar', ({ kode }) => lihatBayar(kode)],
  ['ringkasan', ({ gor }) => gor.pemilik.rpc('ringkasan', { p_senin: senin(besok) })],
]) {
  test(`${nama} melepas yang habis dan menyiarkannya sekali saja`, async () => {
    const s = await siapkan();
    await lewatkan(s.token);
    await db.sql('delete from realtime.terkirim');
    await baca(s);
    assert.deepEqual(await s.gor.pemilik.sql('select status from public.pesanan'), [{ status: 'batal' }]);
    for (let i = 0; i < 3; i++) await baca(s);
    assert.deepEqual(await db.sql('select payload from realtime.terkirim'), [{ payload: { tanggal: besok } }]);
  });
}

test('ringkasan tidak menghitung yang habis, dan pendapatan hanya dari yang dibayar', async () => {
  const { gor, token, kode } = await siapkan();
  const ringkasan = () => gor.pemilik.rpc('ringkasan', { p_senin: senin(besok) });
  assert.partialDeepStrictEqual(await ringkasan(), { jumlah: 1, pendapatan: 0 });
  await bayar(kode);
  assert.partialDeepStrictEqual(await ringkasan(), { jumlah: 1, pendapatan: 180000 });
  const token2 = randomUUID();
  await pesan(gor, { p_token: token2, p_mulai: 9, p_selesai: 10 });
  assert.equal((await ringkasan()).jumlah, 2);
  await lewatkan(token2);
  const hasil = await ringkasan();
  assert.partialDeepStrictEqual(hasil, { jumlah: 1, pendapatan: 180000 });
  assert.equal(hasil.per_jam.find((j) => j.jam === 9).terpesan, 0);
  assert.equal((await baris(token)).status, 'aktif');
});

test('token yang sama tetap memberi pesanan yang sama, juga setelah habis', async () => {
  const { gor, token, kode } = await siapkan();
  assert.equal((await pesan(gor, { p_token: token })).kode_bayar, kode);
  await lewatkan(token);
  assert.partialDeepStrictEqual(await pesan(gor, { p_token: token }), { kode_bayar: kode, status: 'batal', sisa_detik: 0 });
  assert.equal((await db.sql('select count(*)::int as n from public.pesanan where gor_id = $1', [gor.id]))[0].n, 1);
});

test('dibatalkan orang dibedakan dari habis', async () => {
  const pemesan = await siapkan();
  const p = await batalkan(pemesan.token);
  assert.partialDeepStrictEqual(p, { status: 'batal', sisa_detik: null, kode_bayar: pemesan.kode });
  const pemilik = await siapkan();
  await pemilik.ubah('batal');
  for (const { kode } of [pemesan, pemilik]) {
    assert.partialDeepStrictEqual(await lihatBayar(kode), { keadaan: 'batal', sisa_detik: null });
    await ditolak(bayar(kode), 'BAYAR_BATAL');
  }
  // Membatalkan setelah batasnya lewat tidak mengubah sebabnya.
  for (const batal of [(s) => batalkan(s.token), (s) => s.ubah('batal')]) {
    const s = await siapkan();
    await lewatkan(s.token);
    await batal(s);
    await batal(s);
    assert.equal((await baris(s.token)).status, 'batal');
    assert.equal((await lihatBayar(s.kode)).keadaan, 'habis');
  }
});

test('lunas online tidak bisa dijadikan belum lunas, tetapi bisa dibatalkan pemilik', async () => {
  const { gor, token, kode, ubah } = await siapkan();
  await bayar(kode);
  await ditolak(ubah('belum_lunas'), 'AKSI_TIDAK_SAH');
  await ubah('lunas'); // tidak mengubah apa pun
  assert.partialDeepStrictEqual(await lihat(token), { lunas: true, metode: 'online' });
  await ubah('batal');
  assert.equal((await lihatBayar(kode)).keadaan, 'batal');
  await ditolak(ubah('belum_lunas'), 'SUDAH_BATAL');
  await ditolak(bayar(kode), 'BAYAR_BATAL');
  assert.equal(await keadaanJam(gor, 19), 'kosong');
});

test('pemilik yang menandai lunas mengubah pesanan yang menunggu menjadi bayar di tempat', async () => {
  const { gor, token, kode, ubah } = await siapkan();
  await ubah('belum_lunas'); // memang belum lunas; batasnya tetap
  assert.ok((await lihat(token)).sisa_detik > 0);
  await ubah('lunas');
  assert.partialDeepStrictEqual(await lihat(token), { lunas: true, status: 'aktif', metode: 'tempat', kode_bayar: null, sisa_detik: null });
  await ditolak(bayar(kode), 'BAYAR_TIDAK_ADA');
  await ubah('belum_lunas');
  assert.partialDeepStrictEqual(await lihat(token), { lunas: false, status: 'aktif', metode: 'tempat', sisa_detik: null, bisa_batal: true });
  await ditolak(pesan(gor), 'JAM_TERISI');
});

test('pemilik tidak bisa menandai lunas pesanan yang sudah habis', async () => {
  const { token, kode, ubah } = await siapkan();
  await lewatkan(token);
  await ditolak(ubah('lunas'), 'BAYAR_HABIS');
  await lihatBayar(kode); // melepasnya
  for (const aksi of ['lunas', 'belum_lunas']) await ditolak(ubah(aksi), 'BAYAR_HABIS');
});

test('pesanan yang sudah batal tidak bisa ditandai lunas atau belum lunas', async () => {
  for (const p_metode of ['online', 'tempat']) {
    const gor = await buatGor(...(p_metode === 'tempat' ? [null] : []));
    const token = randomUUID();
    await pesan(gor, { p_token: token, p_metode });
    await batalkan(token);
    const sebelum = await baris(token);
    for (const p_aksi of ['lunas', 'belum_lunas'])
      await ditolak(gor.pemilik.rpc('ubah_pesanan', { p_id: sebelum.id, p_aksi }), 'SUDAH_BATAL');
    await gor.pemilik.rpc('ubah_pesanan', { p_id: sebelum.id, p_aksi: 'batal' }); // percobaan ulang aman
    assert.deepEqual(await baris(token), sebelum);
  }
});

test('setelah GOR kedaluwarsa tidak ada yang bisa dibayar', async () => {
  const { gor, kode } = await siapkan();
  const lunas = (await pesan(gor, { p_mulai: 9, p_selesai: 10 })).kode_bayar;
  await bayar(lunas);
  await db.sql(`update public.gor set kedaluwarsa = now() where id = $1`, [gor.id]);
  await ditolak(bayar(kode), 'GOR_TIDAK_ADA');
  assert.equal((await lihatBayar(kode)).keadaan, 'menunggu');
  assert.equal((await bayar(lunas)).keadaan, 'lunas');
});

test('pesanan tetap hanya terbaca pemiliknya', async () => {
  const { gor, kode } = await siapkan();
  const lain = db.sebagai('authenticated', (await buatGor()).uid);
  assert.deepEqual(await lain.sql('select kode_bayar from public.pesanan'), []);
  await assert.rejects(anon.sql('select kode_bayar from public.pesanan'), /permission denied/);
  await assert.rejects(gor.pemilik.sql('update public.pesanan set lunas = true'), /permission denied/);
  assert.ok(!JSON.stringify(await jadwal(gor)).includes(kode));
  await assert.rejects(anon.sql('select public.lepas_habis($1)', [gor.id]), /permission denied/);
});

test('0004 dipasang di atas data lama, dan menjalankannya dua kali tidak mengubah apa pun', async (t) => {
  const lama = await buatDb(['0001_tabel.sql', '0002_fungsi.sql']);
  t.after(() => lama.tutup());
  const pemilik = lama.sebagai('authenticated', await lama.penggunaBaru());
  const kode = await pemilik.rpc('buat_demo');
  const isi = () => lama.sql('select id, status, lunas, total from public.pesanan order by id');
  const sebelum = await isi();
  await lama.pasang('0004_bayar.sql');
  assert.deepEqual(await isi(), sebelum);
  assert.deepEqual(await lama.sql('select distinct metode, kode_bayar, batas_bayar from public.pesanan'), [{ metode: 'tempat', kode_bayar: null, batas_bayar: null }]);

  const potret = () => lama.sql(
    `select proname, pg_get_functiondef(oid) as isi, proacl::text from pg_proc where pronamespace = 'public'::regnamespace and prokind = 'f' and prolang <> (select oid from pg_language where lanname = 'c') order by proname`);
  const terpasang = await potret();
  await assert.rejects(lama.pasang('0004_bayar.sql'), /already exists/);
  await lama.sql('rollback');
  assert.deepEqual(await potret(), terpasang);

  const { lapangan } = await lama.sebagai('anon').rpc('jadwal', { p_kode: kode, p_tanggal: tambahHari(hariIni(), 13) });
  const { kode_bayar } = await lama.sebagai('anon').rpc('pesan', {
    p_kode: kode, p_token: randomUUID(), p_lapangan: lapangan[0].id, p_tanggal: tambahHari(hariIni(), 13), p_mulai: 12, p_selesai: 13,
    p_nama: 'Budi', p_wa: '081234567890', p_metode: 'online',
  });
  assert.equal((await lama.sebagai('anon').rpc('bayar_simulasi', { p_kode: kode_bayar })).keadaan, 'lunas');
});

test('0006 bisa dijalankan ulang, dan pesanan bayar di tempat yang sudah ada tetap bisa dilihat, dikirim ulang, dan dibatalkan', async (t) => {
  const lama = await buatDb(['0001_tabel.sql', '0002_fungsi.sql', '0004_bayar.sql', '0005_batas_demo.sql']);
  t.after(() => lama.tutup());
  const kode = await lama.sebagai('authenticated', await lama.penggunaBaru()).rpc('buat_demo');
  const tamu = lama.sebagai('anon');
  const p_tanggal = tambahHari(hariIni(), 13);
  const { lapangan } = await tamu.rpc('jadwal', { p_kode: kode, p_tanggal });
  const isi = {
    p_kode: kode, p_token: randomUUID(), p_lapangan: lapangan[0].id, p_tanggal, p_mulai: 12, p_selesai: 13,
    p_nama: 'Budi', p_wa: '081234567890', p_metode: 'tempat',
  };
  const sebelum = await tamu.rpc('pesan', isi);
  const izin = () => lama.sql(`select proacl::text, proconfig, prosecdef from pg_proc where proname = 'pesan'`);
  const izinLama = await izin();
  for (let i = 0; i < 2; i++) await lama.pasang('0006_bayar_dulu.sql');
  assert.deepEqual(await izin(), izinLama);
  assert.deepEqual(await tamu.rpc('pesan', isi), sebelum); // kirim ulang dari sebelum 0006
  await ditolak(tamu.rpc('pesan', { ...isi, p_token: randomUUID(), p_mulai: 14, p_selesai: 15 }), 'METODE_TIDAK_SAH');
  assert.equal((await tamu.rpc('batalkan_pesanan', { p_token: isi.p_token })).status, 'batal');
});
