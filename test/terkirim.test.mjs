import test from 'node:test';
import assert from 'node:assert/strict';
import { kunciPesanan, tandaPesanan } from '../src/lib/jadwal.mjs';
import { ingat, periksa, sebabTerisi, setelahCek } from '../src/lib/terkirim.mjs';

const kunci = (token, metode = 'online', ganti = {}) =>
  ({ token, tanda: tandaPesanan('2026-12-26', { lapanganId: 'a', mulai: 10, selesai: 12, ...ganti }, metode) });
const T1 = kunci('t1');
const T2 = kunci('t2', 'tempat');
const lain = kunci('t3', 'online', { lapanganId: 'b' });
/** Server tiruan: status per token, 'mati' berarti tidak menjawab. */
const server = (isi) => async ({ token }) => {
  if (isi[token] === 'mati') throw new Error(token);
  return isi[token] ?? null;
};
const token = (daftar) => daftar.map((k) => k.token);

test('dua balasan hilang dengan cara bayar berbeda: keduanya diingat, dan kembali ke yang pertama memakai tokennya', () => {
  const ragu = ingat(ingat(ingat([], T1), T2), T1);
  assert.deepEqual(token(ragu), ['t1', 't2']);
  assert.equal(kunciPesanan([...ragu, T2], T1.tanda, () => 'baru').token, 't1');
  assert.equal(kunciPesanan([...ragu, T1], T2.tanda, () => 'baru').token, 't2');
});

test('yang belum tercatat tetap diingat, karena masih bisa tiba', async () => {
  const awal = { ragu: [T1, T2], tercatat: [] };
  const satu = setelahCek(awal, (await periksa(awal.ragu, server({}))).hasil);
  assert.deepEqual([token(satu.ragu), satu.masuk], [['t1', 't2'], []]);
  const dua = setelahCek(satu, (await periksa(satu.ragu, server({ t1: 'aktif' }))).hasil);
  assert.deepEqual([token(dua.ragu), token(dua.masuk), token(dua.tercatat)], [['t2'], ['t1'], ['t1']]);
});

test('yang masuk lalu batal dikabarkan, tetapi tidak dianggap mengisi jam', () => {
  const batal = setelahCek({ ragu: [T1], tercatat: [lain] }, [{ kunci: T1, status: 'batal' }]);
  assert.deepEqual([token(batal.masuk), token(batal.tercatat)], [['t1'], ['t3']]);
  assert.deepEqual(setelahCek({ ragu: [], tercatat: [T1, lain] }, [{ kunci: T1, status: 'batal' }]).tercatat, [lain]);
  assert.deepEqual(setelahCek({ ragu: [], tercatat: [T1] }, [{ kunci: T1, status: null }]).tercatat, []);
});

test('pemeriksaan yang gagal tidak dianggap "tidak tercatat"', async () => {
  const cek = await periksa([T1, T2], server({ t1: 'mati', t2: 'aktif' }));
  assert.equal(cek.gagal.message, 't1');
  assert.deepEqual(token(cek.belum), ['t1']);
  const sesudah = setelahCek({ ragu: [T1, T2], tercatat: [] }, cek.hasil);
  assert.deepEqual([token(sesudah.ragu), token(sesudah.masuk)], [['t1'], ['t2']]);
});

test('jam terisi: milik sendiri, belum pasti, atau sungguh orang lain', async () => {
  const sebab = async (isi) => sebabTerisi(await periksa([T1, T2], server(isi)));
  assert.equal(await sebab({ t1: 'aktif' }), 'JAM_SENDIRI');
  assert.equal(await sebab({ t1: 'mati', t2: 'aktif' }), 'JAM_SENDIRI');
  assert.equal(await sebab({ t1: 'mati' }), 'JAM_RAGU');
  assert.equal(await sebab({ t1: 'batal' }), 'JAM_TERISI');
  assert.equal(await sebab({}), 'JAM_TERISI');
  assert.equal(sebabTerisi(await periksa([], server({}))), 'JAM_TERISI');
});
