import { jadwal, pesananHari, pesanTelepon, ubahPesanan, type AksiPesanan, type Gor, type Jadwal, type PesananHari } from '../lib/api';
import { statusBayar } from '../lib/bayar.mjs';
import { hitungHari, papanHari } from '../lib/hari.mjs';
import { alasanLepas, bertumpuk, tandaPesanan, totalPilihan } from '../lib/jadwal.mjs';
import { ketuk, type Pilihan } from '../lib/pilihan.mjs';
import { cocokkan, setelahTercatat, tambahRagu, tandaIsi, type Tertunda } from '../lib/ragu.mjs';
import { jam, namaSah, pesanGalat, rapikanWa, rupiah } from '../lib/teks.mjs';
import { hariIni, labelTanggal, senin, tambahHari } from '../lib/waktu.mjs';
import type { Induk } from './pemilik';
import { gambarPapan, saatPapanDiketuk, tombolPetak } from './pemilik-papan';
import { el, tandai, tanyakan, terlihat, ukurPanel } from './tampilan';
import { gambarDeret } from './tanggal';

type PerTanggal = Record<string, PesananHari[]>;
/** `jadwal` null untuk tanggal yang sudah lewat. `perTanggal` juga berisi tanggal pesanan yang balasannya hilang. */
type Hari = { tanggal: string; gor: Gor; jadwal: Jadwal | null; pesanan: PesananHari[]; perTanggal: PerTanggal };
type Masuk = ReturnType<typeof cocokkan>['masuk'];

const form = el<HTMLFormElement>('form');
const nama = el<HTMLInputElement>('nama');
const wa = el<HTMLInputElement>('wa');
const loncat = el<HTMLInputElement>('loncat');

const BELUM_PASTI = 'Belum pasti pesanan tadi masuk atau tidak. Jangan dicatat ulang dulu. Halaman ini memeriksa lagi begitu tersambung.';

const peringatanUang = ({ lunas, metode }: PesananHari) =>
  !lunas ? ''
  : metode === 'online' ? ' Pesanan ini lunas online, jadi uangnya perlu dikembalikan ke pemesan. Di demo ini tidak ada uangnya.'
  : ' Pesanan ini sudah lunas, jadi uangnya perlu Anda kembalikan sendiri.';

export function pasangJadwal(induk: Induk) {
  let kini = hariIni();
  let hari = kini;
  let data: Hari | null = null; // bisa milik tanggal sebelumnya selama tanggal baru dimuat
  let pilihan: Pilihan | null = null;
  let terbuka: string | null = null; // id pesanan yang rinciannya tampil
  let ragu: Tertunda[] = [];
  let mengirim = false;
  let gagal = false; // tanggal yang dipilih belum bisa dimuat

  const kabar = (teks: string) => (el('kabar').textContent = teks);
  /** Peringatan jangan mencatat ulang tetap tampil sampai pesanannya diperiksa. */
  const hapusKabar = () => kabar(belumDicek().length ? BELUM_PASTI : '');
  const belumDicek = () => ragu.filter((r) => !r.dicek);
  const pesananTerbuka = () => data?.pesanan.find((p) => p.id === terbuka);
  const ukur = ukurPanel(el('panel'));
  let batasTerdekat: ReturnType<typeof setTimeout>;

  function gambarTanggal() {
    const awal = senin(kini);
    const semua: string[] = [];
    for (let t = awal; t <= tambahHari(kini, 13); t = tambahHari(t, 1)) semua.push(t);
    gambarDeret(el('tanggal'), semua, hari, true);
    const batas = semua.at(-1)!;
    if (loncat.max !== batas) loncat.max = batas; // menulisnya ulang memutus angka yang sedang diketik
    if (document.activeElement !== loncat) loncat.value = hari;
  }

  function tampakkanTanggal() {
    const deret = el('tanggal');
    const b = deret.querySelector<HTMLElement>('[aria-pressed=true]');
    if (b) deret.scrollLeft = b.offsetLeft - deret.offsetLeft - (deret.clientWidth - b.offsetWidth) / 2;
  }

  function gambarRincian(p: PesananHari) {
    const batal = p.status === 'batal';
    const online = p.metode === 'online';
    const isi = {
      'd-nama': p.nama,
      'd-jam': `${labelTanggal(data!.tanggal)}, ${jam(p.jam_mulai)}\u2060–\u2060${jam(p.jam_selesai)}`, // rentangnya tidak terpotong baris
      'd-lapangan': data!.gor.lapangan.find((l) => l.id === p.lapangan_id)?.nama ?? '',
      'd-asal': `${p.asal === 'telepon' ? 'Telepon' : 'Online'}, kode ${p.kode}`,
      'd-metode': online ? 'Online, simulasi tanpa uang sungguhan' : 'Di tempat',
      'd-status': statusBayar(p),
      'd-catatan': online && !batal && !p.lunas ? 'Tekan "Tandai lunas" hanya bila Anda sudah menerima uangnya langsung. Pemesan tidak perlu membayar online lagi.' : '',
      'd-total': rupiah(p.total),
    };
    for (const [id, teks] of Object.entries(isi)) el(id).textContent = teks;

    const nomor = rapikanWa(p.wa ?? '');
    const tautan = el<HTMLAnchorElement>('d-wa');
    tautan.hidden = !nomor;
    if (nomor) {
      tautan.href = `https://wa.me/${nomor}`;
      tautan.textContent = `+${nomor}`;
    }
    el('d-tanpa-wa').textContent = nomor ? '' : p.wa || 'Tidak dicatat';

    if (!mengirim) el('d-lunas').textContent = p.lunas ? 'Tandai belum lunas' : 'Tandai lunas';
    el('d-lunas').hidden = batal || (online && p.lunas);
    el('d-batal').hidden = batal;
    if (batal) el('d-yakin').hidden = true;
  }

  function gambarRingkas() {
    if (!data || data.tanggal !== hari) {
      el('r-jam').textContent = labelTanggal(hari);
      el('r-rinci').textContent = gagal ? 'Jadwal tanggal ini belum bisa dimuat.' : 'Memuat jadwal…';
      el('r-total').textContent = '';
    } else if (pilihan) {
      const l = data.gor.lapangan.find((x) => x.id === pilihan!.lapanganId)!;
      el('r-jam').textContent = `${l.nama}, ${jam(pilihan.mulai)}–${jam(pilihan.selesai)}`;
      el('r-rinci').textContent = 'Ketuk jam berikutnya untuk menambah.';
      el('r-total').textContent = rupiah(totalPilihan(data.jadwal!, pilihan));
    } else {
      const { jumlah, belumLunas, menunggu } = hitungHari(data.pesanan);
      const belum = [belumLunas && `${belumLunas} belum lunas`, menunggu && `${menunggu} menunggu bayar`].filter(Boolean).join(', ');
      const libur = data.jadwal?.libur || data.gor.libur.includes(hari);
      const bisaPesan = !libur && data.jadwal?.lapangan.some((l) => l.jam.some((j) => j.keadaan === 'kosong'));
      el('r-jam').textContent = `${labelTanggal(hari)}${libur ? ' libur' : ''}: ${jumlah ? `${jumlah} pesanan, ${belum || 'semua lunas'}` : 'belum ada pesanan'}`;
      el('r-rinci').textContent = [
        libur && jumlah ? 'Pesanan yang ada tetap berlaku.' : '',
        jumlah ? 'Ketuk pesanan untuk rinciannya.' : '',
        bisaPesan ? 'Ketuk jam kosong untuk mencatat pesanan telepon.' : '',
      ].filter(Boolean).join(' ');
      el('r-total').textContent = '';
    }
    el('kirim').textContent = mengirim ? 'Mengirim…' : belumDicek().length ? 'Periksa pesanan' : 'Catat pesanan';
  }

  function gambar() {
    const fokus = document.activeElement as HTMLElement | null;
    const p = pesananTerbuka();
    if (!p) terbuka = null;
    el('rincian').hidden = !p;
    el('ringkas').hidden = !!p;
    form.hidden = !pilihan;
    if (p) gambarRincian(p);
    gambarRingkas();
    if (data) gambarPapan(papanHari(data), data.gor, pilihan, terbuka);
    const basi = data?.tanggal !== hari;
    el('jadwal').classList.toggle('basi', !!data && basi);
    el('jadwal').inert = basi || mengirim;
    el('tanggal').inert = mengirim;
    loncat.disabled = mengirim;
    ukur();
    // Hanya fokus yang hilang karena isinya disembunyikan yang dipindah.
    if (fokus && fokus !== document.body && el('panel').contains(fokus) && !terlihat(fokus)) el('kabar').focus({ preventScroll: true });
  }

  function pindahHari(tanggal: string, sebab = '') {
    hari = tanggal;
    gagal = false;
    pilihan = null;
    terbuka = null;
    el('d-yakin').hidden = true;
    if (sebab) kabar(sebab);
    else hapusKabar();
    gambarTanggal();
    gambar();
  }

  const sebutan = ({ isi }: Tertunda) =>
    `${isi.nama.trim()}, ${data?.gor.lapangan.find((l) => l.id === isi.lapangan)?.nama ?? ''} ${labelTanggal(isi.tanggal)} ${jam(isi.mulai)}–${jam(isi.selesai)}`;
  const dipilih = (isi: Tertunda['isi']) => !!pilihan && tandaPesanan(hari, pilihan) === tandaIsi(isi);

  const teksMasuk = (masuk: Masuk) =>
    masuk.map(({ ragu: r }) => `Pesanan ${sebutan(r)}, ternyata sudah masuk. ${r.diganti ? 'Batalkan bila tidak jadi dipakai.' : 'Tidak perlu dicatat lagi.'}`);

  const teksBelumMasuk = (belum: Tertunda[]) =>
    belum.map((r) => `Pesanan ${sebutan(r)}, belum masuk. ${dipilih(r.isi) ? 'Tekan "Catat pesanan" untuk mengirimnya lagi.' : 'Pilih lagi jamnya bila ingin mencatatnya.'}`);

  /** Mencari pesanan yang balasannya hilang di daftar terbaru. `belum` hanya yang baru kali ini diperiksa. */
  function selesaikanRagu(perTanggal: PerTanggal) {
    const baruDicek = new Set(belumDicek().map((r) => r.isi));
    const { masuk, sisa } = cocokkan(ragu, perTanggal);
    ragu = sisa;
    for (const { pesanan, ragu: { isi } } of masuk) {
      if (dipilih(isi)) pilihan = null;
      if (!pilihan && nama.value === isi.nama) nama.value = wa.value = ''; // bila masih ada pilihan, namanya sedang dipakai
      if (!pilihan && !terbuka && isi.tanggal === hari) terbuka = pesanan.id;
    }
    return { masuk, belum: sisa.filter((r) => r.dicek && baruDicek.has(r.isi)) };
  }

  /** Daftar pesanan untuk semua tanggal yang masih diragukan. */
  async function muatRagu(ada: PerTanggal = {}) {
    const tanggal = [...new Set(ragu.map((r) => r.isi.tanggal))].filter((t) => !(t in ada));
    return { ...ada, ...Object.fromEntries(await Promise.all(tanggal.map(async (t) => [t, await pesananHari(t)] as const))) };
  }

  async function ambil(gor: Gor): Promise<Hari> {
    const tanggal = hari;
    // Untuk tanggal lama pun jadwal hari ini diminta, karena hanya server yang tahu pasti demonya masih berlaku.
    // Sekaligus jadwal() melepas pesanan yang habis waktu bayarnya, jadi daftar pesanan baru dibaca sesudahnya.
    const j = await jadwal(gor.kode, tanggal < kini ? kini : tanggal);
    const pesanan = await pesananHari(tanggal);
    return { tanggal, gor, jadwal: j.tanggal === tanggal ? j : null, pesanan, perTanggal: await muatRagu({ [tanggal]: pesanan }) };
  }

  /** Muat ulang saat batas bayar terdekat lewat. Bila jam perangkat salah, pemuatan berkala yang menyusul. */
  function tungguBatas(pesanan: PesananHari[]) {
    clearTimeout(batasTerdekat);
    const sisa = pesanan.filter((p) => p.status === 'aktif' && p.batas_bayar).map((p) => Date.parse(p.batas_bayar!) - Date.now());
    const terdekat = Math.min(...sisa.filter((n) => n > 0));
    if (terdekat < 16 * 60_000) batasTerdekat = setTimeout(() => induk.muat(), terdekat + 1000);
  }

  /** false bila datanya sudah tidak cocok dengan layar dan harus dilewatkan. */
  function terima(baru: Hari) {
    if (baru.tanggal !== hari || mengirim) return false;
    const lama = data?.tanggal === hari ? pesananTerbuka() : undefined;
    const pertama = !data;
    data = baru;
    gagal = false;
    tungguBatas(baru.pesanan);

    // Pengiriman menggugurkan pemuatan yang dimulai sebelumnya, jadi daftar ini pasti lebih baru dari semua isi `ragu`.
    const { masuk, belum } = selesaikanRagu(baru.perTanggal);
    const p = pesananTerbuka();
    const berubah = lama && p && lama.id === p.id && statusBayar(lama) !== statusBayar(p);
    if (berubah) el('d-yakin').hidden = true; // pertanyaannya bisa sudah tidak tepat, misalnya baru saja lunas
    const alasan = pilihan && (baru.jadwal ? alasanLepas(baru.jadwal, pilihan) : 'JAM_LEWAT');
    if (alasan) pilihan = null;
    const berita = [
      ...teksMasuk(masuk),
      ...teksBelumMasuk(belum),
      berubah ? (p.status === 'batal' ? `Pesanan ${p.nama} ${p.batas_bayar ? 'batal karena waktu bayarnya habis' : 'sudah dibatalkan'}.` : `Pesanan ${p.nama} sekarang ${statusBayar(p).toLowerCase()}.`) : '',
      alasan ? `${pesanGalat(alasan)}${nama.value ? ' Nama dan nomornya masih tersimpan di formulir.' : ''}` : '',
    ].filter(Boolean);
    if (berita.length) kabar(berita.join(' '));
    gambar();
    if (pertama) requestAnimationFrame(tampakkanTanggal);
    return true;
  }

  function gantiHari() {
    const baru = hariIni();
    if (baru === kini || mengirim) return;
    const diHariIni = hari === kini;
    kini = baru;
    // Rincian pesanan yang sedang dibaca tidak ditutup; tanggalnya memang masih ada.
    if (diHariIni && !terbuka) pindahHari(kini, pilihan ? 'Hari sudah berganti. Pilih jam lagi.' : '');
    else gambarTanggal();
  }

  function isianSah() {
    tandai(nama, namaSah(nama.value) ? '' : pesanGalat('NAMA_TIDAK_SAH'));
    tandai(wa, !wa.value.trim() || rapikanWa(wa.value) ? '' : 'Nomornya belum benar, contohnya 0812 3456 7890. Boleh dikosongkan.');
    const salah = [nama, wa].find((i) => i.getAttribute('aria-invalid') === 'true');
    salah?.focus();
    return !salah;
  }

  async function periksaRagu() {
    const perTanggal = await muatRagu();
    if (data && data.tanggal in perTanggal) data = { ...data, pesanan: perTanggal[data.tanggal] };
    return selesaikanRagu(perTanggal);
  }

  function mulaiKirim() {
    mengirim = true;
    kabar('');
    gambar();
    el('kirim').setAttribute('aria-disabled', 'true');
  }

  function selesaiKirim() {
    mengirim = false;
    el('kirim').removeAttribute('aria-disabled');
    induk.gugurkan();
    gambar();
    induk.muat();
  }

  /** Galat saat mengirim yang bisa diperbaiki pemilik. */
  function gagalKirim(kode: string, awalan: string[]) {
    if (kode === 'NAMA_TIDAK_SAH' || kode === 'WA_TIDAK_SAH') {
      const isian = kode === 'NAMA_TIDAK_SAH' ? nama : wa;
      tandai(isian, pesanGalat(kode));
      kabar(awalan.join(' '));
      isian.focus();
    } else kabar([...awalan, pesanGalat(kode === 'JAM_TIDAK_SAH' ? 'JAM_HILANG' : kode)].join(' '));
    if (['JAM_TERISI', 'JAM_LEWAT', 'JAM_TIDAK_SAH', 'TANGGAL_TIDAK_SAH', 'LIBUR'].includes(kode)) pilihan = null;
  }

  // pesan_telepon tidak punya token: bila balasannya hilang, daftar pesanan diperiksa dulu sebelum boleh dikirim lagi.
  async function kirim() {
    if (mengirim) return;
    if (!pilihan || !data) return kabar('Pilih jam kosong dulu di jadwal.');
    if (!isianSah()) return;
    const isi = { lapangan: pilihan.lapanganId, tanggal: hari, mulai: pilihan.mulai, selesai: pilihan.selesai, nama: nama.value, wa: wa.value };
    const dikenal = new Set(data.pesanan.map((p) => p.id));
    let terkirim = false;
    try {
      mulaiKirim();
      if (ragu.length) {
        const { masuk, belum } = await periksaRagu();
        if (masuk.length || belum.length) {
          const tertahan = pilihan && !belum.some((r) => dipilih(r.isi)) ? ['Pilihan yang sekarang belum dicatat.'] : [];
          return kabar([...teksMasuk(masuk), ...teksBelumMasuk(belum), ...tertahan].join(' '));
        }
      }
      terkirim = true;
      const p = await pesanTelepon(isi);
      // Pengiriman lama untuk jam lain masih bisa tiba terlambat, jadi tetap diingat.
      ragu = setelahTercatat(ragu, isi);
      pilihan = null;
      nama.value = wa.value = '';
      kabar(`Pesanan ${p.nama} tercatat, ${labelTanggal(p.tanggal)} ${jam(p.mulai)}–${jam(p.selesai)}, ${rupiah(p.total)}. Kode ${p.kode}.`);
    } catch (galat) {
      const kode = induk.tolak(galat);
      if (!kode) return;
      if (kode === 'LAYANAN_MATI') {
        if (terkirim) {
          ragu = tambahRagu(ragu, { isi, dikenal });
          kabar('Belum ada balasan. Memeriksa apakah pesanannya masuk…');
          await putuskanRagu();
        } else kabar(BELUM_PASTI);
      } else {
        const masuk = kode === 'JAM_TERISI' && ragu.length ? await periksaRagu().then((h) => h.masuk, () => []) : [];
        // Bisa jadi yang mengisi jam itu pengiriman sebelumnya, bukan orang lain.
        if (masuk.some((m) => bertumpuk(tandaIsi(m.ragu.isi), tandaIsi(isi)))) {
          pilihan = null;
          kabar(teksMasuk(masuk).join(' '));
        } else gagalKirim(kode, teksMasuk(masuk));
      }
    } finally {
      selesaiKirim();
    }
  }

  async function putuskanRagu() {
    el('kirim').textContent = 'Memeriksa…';
    try {
      const { masuk, belum } = await periksaRagu();
      kabar([...teksMasuk(masuk), ...teksBelumMasuk(belum)].join(' '));
    } catch (galat) {
      if (induk.tolak(galat)) kabar(BELUM_PASTI);
    }
  }

  async function ubah(aksi: AksiPesanan, tombol: HTMLElement) {
    const p = pesananTerbuka();
    if (!p || mengirim) return;
    try {
      mengirim = true;
      kabar('');
      gambar();
      tombol.textContent = 'Menyimpan…';
      tombol.setAttribute('aria-disabled', 'true');
      await ubahPesanan(p.id, aksi);
      if (aksi === 'batal') {
        p.status = 'batal';
        terbuka = null;
        kabar(`Pesanan ${p.nama} dibatalkan.`);
      } else {
        if (aksi === 'lunas' && !p.lunas) p.metode = 'tempat'; // sama dengan ubah_pesanan() di database
        p.lunas = aksi === 'lunas';
        p.batas_bayar = null;
        kabar(p.lunas ? 'Ditandai lunas.' : 'Ditandai belum lunas.');
      }
    } catch (galat) {
      const kode = induk.tolak(galat);
      if (kode === 'SUDAH_BATAL' || kode === 'BAYAR_HABIS') {
        // Supaya kabarnya tidak tertimpa saat dimuat ulang.
        p.status = 'batal';
        if (kode === 'SUDAH_BATAL') p.batas_bayar = null;
      }
      if (kode) kabar(kode === 'LAYANAN_MATI' ? 'Belum ada balasan, jadi belum pasti tersimpan. Coba lagi, itu aman.' : pesanGalat(kode));
    } finally {
      tombol.removeAttribute('aria-disabled');
      el('d-batal').textContent = 'Batalkan';
      selesaiKirim();
    }
  }

  saatPapanDiketuk((lapanganId, j) => {
    if (!data || mengirim) return;
    hapusKabar();
    el('d-yakin').hidden = true;
    const p = data.pesanan.find((x) => x.status === 'aktif' && x.lapangan_id === lapanganId && j >= x.jam_mulai && j < x.jam_selesai);
    if (p) {
      pilihan = null;
      terbuka = p.id;
      gambar();
      return el('d-nama').focus({ preventScroll: true });
    }
    terbuka = null;
    const jamnya = data.jadwal?.lapangan.find((l) => l.id === lapanganId)?.jam ?? [];
    pilihan = ketuk(pilihan, lapanganId, j, (n) => jamnya.some((x) => x.jam === n && x.keadaan === 'kosong'));
    gambar();
    // Panel di HP bertambah tinggi; petak yang baru diketuk jangan sampai tertutup.
    tombolPetak(lapanganId, j)?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, () => nama.focus());

  function tutup() {
    if (mengirim) return;
    const [lapangan, j] = pilihan ? [pilihan.lapanganId, pilihan.mulai] : [pesananTerbuka()?.lapangan_id, pesananTerbuka()?.jam_mulai];
    pilihan = null;
    terbuka = null;
    el('d-yakin').hidden = true;
    hapusKabar();
    gambar();
    if (lapangan) (tombolPetak(lapangan, j!) ?? el('kabar')).focus({ preventScroll: true });
  }

  function pilihTanggal(tanggal: string) {
    if (mengirim || tanggal === hari) return;
    pindahHari(tanggal);
    induk.muat();
  }

  el('tanggal').addEventListener('click', (e) => {
    const { tanggal } = (e.target as HTMLElement).closest('button')?.dataset ?? {};
    if (tanggal) pilihTanggal(tanggal);
  });
  let kabarLoncat = '';
  function hapusKabarLoncat() {
    if (kabarLoncat && el('kabar').textContent === kabarLoncat) hapusKabar();
    kabarLoncat = '';
  }
  loncat.addEventListener('change', () => {
    hapusKabarLoncat();
    if (!loncat.value || +loncat.value.slice(0, 4) < 1000) return; // tahunnya masih diketik
    const { rangeUnderflow, rangeOverflow } = loncat.validity;
    if (rangeUnderflow || rangeOverflow) {
      const batas = rangeUnderflow ? loncat.min : loncat.max;
      kabarLoncat = `Pilih tanggal ${rangeUnderflow ? 'mulai' : 'sampai'} ${labelTanggal(batas)} ${batas.slice(0, 4)}.`;
      return kabar(kabarLoncat);
    }
    pilihTanggal(loncat.value);
    tampakkanTanggal();
  });
  loncat.addEventListener('blur', () => {
    loncat.value = hari;
    hapusKabarLoncat();
  });
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    kirim();
  });
  el('f-tutup').addEventListener('click', tutup);
  el('d-tutup').addEventListener('click', tutup);
  el('d-lunas').addEventListener('click', () => ubah(pesananTerbuka()?.lunas ? 'belum_lunas' : 'lunas', el('d-lunas')));
  el('d-batal').addEventListener('click', async () => {
    const p = pesananTerbuka();
    if (!p || mengirim) return;
    const ya = await tanyakan(el('d-yakin'), `Batalkan pesanan ${p.nama}? Pesanan yang batal tidak bisa diaktifkan lagi.${peringatanUang(p)}`);
    el('d-batal').focus();
    if (ya && terbuka === p.id) ubah('batal', el('d-batal'));
  });

  gambarTanggal();
  return { ambil, terima, gantiHari, tampil: () => !!data, gagalMuat: () => ((gagal = true), gambar()) };
}
