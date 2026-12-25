import { jadwal, pesananHari, pesanTelepon, ubahPesanan, type AksiPesanan, type Gor, type Jadwal, type PesananHari } from '../lib/api';
import { cariTelepon, hitungHari, papanHari, type Ragu } from '../lib/hari.mjs';
import { alasanLepas, tandaPesanan, totalPilihan } from '../lib/jadwal.mjs';
import { ketuk, type Pilihan } from '../lib/pilihan.mjs';
import { jam, namaSah, pesanGalat, rapikanWa, rupiah } from '../lib/teks.mjs';
import { hariIni, labelTanggal, senin, tambahHari } from '../lib/waktu.mjs';
import type { Induk } from './pemilik';
import { gambarPapan, saatPapanDiketuk, tombolPetak } from './pemilik-papan';
import { el, tandai, tanyakan, ukurPanel } from './tampilan';
import { gambarDeret } from './tanggal';

/** `jadwal` null untuk tanggal yang sudah lewat. */
type Hari = { tanggal: string; gor: Gor; jadwal: Jadwal | null; pesanan: PesananHari[]; ragu: Ragu | null; masuk?: PesananHari };

const form = el<HTMLFormElement>('form');
const nama = el<HTMLInputElement>('nama');
const wa = el<HTMLInputElement>('wa');
const loncat = el<HTMLInputElement>('loncat');

const BELUM_MASUK = 'Pesanan tadi belum masuk. Tekan "Catat pesanan" untuk mengirimnya lagi.';
const BELUM_PASTI = 'Belum pasti pesanan tadi masuk atau tidak. Jangan dicatat ulang dulu. Halaman ini memeriksa lagi begitu tersambung.';

const tandaIsi = (isi: Ragu['isi']) => tandaPesanan(isi.tanggal, { ...isi, lapanganId: isi.lapangan });

export function pasangJadwal(induk: Induk) {
  let kini = hariIni();
  let hari = kini;
  let data: Hari | null = null; // bisa milik tanggal sebelumnya selama tanggal baru dimuat
  let pilihan: Pilihan | null = null;
  let terbuka: string | null = null; // id pesanan yang rinciannya tampil
  let ragu: Ragu | null = null; // pesanan telepon yang balasannya hilang: bisa jadi sudah tercatat
  let raguDicek = false;
  let raguDiganti = false; // sesudahnya pesanan untuk jam lain sudah tercatat
  let mengirim = false;
  let gagal = false; // tanggal yang dipilih belum bisa dimuat

  const kabar = (teks: string) => (el('kabar').textContent = teks);
  /** Peringatan jangan mencatat ulang tetap tampil sampai pesanannya diperiksa. */
  const hapusKabar = () => kabar(ragu && !raguDicek ? BELUM_PASTI : '');
  const pesananTerbuka = () => data?.pesanan.find((p) => p.id === terbuka);
  const ukur = ukurPanel(el('panel'));

  function gambarTanggal() {
    const awal = senin(kini);
    const semua: string[] = [];
    for (let t = awal; t <= tambahHari(kini, 13); t = tambahHari(t, 1)) semua.push(t);
    gambarDeret(el('tanggal'), semua, hari, true);
    loncat.max = semua.at(-1)!;
    if (document.activeElement !== loncat) loncat.value = hari;
  }

  function tampakkanTanggal() {
    const deret = el('tanggal');
    const b = deret.querySelector<HTMLElement>('[aria-pressed=true]');
    if (b) deret.scrollLeft = b.offsetLeft - deret.offsetLeft - (deret.clientWidth - b.offsetWidth) / 2;
  }

  function gambarRincian(p: PesananHari) {
    const batal = p.status === 'batal';
    const isi = {
      'd-nama': p.nama,
      'd-jam': `${labelTanggal(data!.tanggal)}, ${jam(p.jam_mulai)}\u2060–\u2060${jam(p.jam_selesai)}`, // rentangnya tidak terpotong baris
      'd-lapangan': data!.gor.lapangan.find((l) => l.id === p.lapangan_id)?.nama ?? '',
      'd-asal': `${p.asal === 'telepon' ? 'Telepon' : 'Online'}, kode ${p.kode}`,
      'd-status': batal ? 'Dibatalkan' : p.lunas ? 'Lunas' : 'Belum lunas',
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
    el('d-lunas').hidden = el('d-batal').hidden = batal;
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
      const { jumlah, belumLunas } = hitungHari(data.pesanan);
      const libur = data.jadwal?.libur || data.gor.libur.includes(hari);
      const bisaPesan = !libur && data.jadwal?.lapangan.some((l) => l.jam.some((j) => j.keadaan === 'kosong'));
      el('r-jam').textContent = `${labelTanggal(hari)}${libur ? ' libur' : ''}: ${jumlah ? `${jumlah} pesanan, ${belumLunas ? `${belumLunas} belum lunas` : 'semua lunas'}` : 'belum ada pesanan'}`;
      el('r-rinci').textContent = [
        libur && jumlah ? 'Pesanan yang ada tetap berlaku.' : '',
        jumlah ? 'Ketuk pesanan untuk rinciannya.' : '',
        bisaPesan ? 'Ketuk jam kosong untuk mencatat pesanan telepon.' : '',
      ].filter(Boolean).join(' ');
      el('r-total').textContent = '';
    }
    el('kirim').textContent = mengirim ? 'Mengirim…' : ragu && !raguDicek ? 'Periksa pesanan' : 'Catat pesanan';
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
    if (fokus && fokus !== document.body && el('panel').contains(fokus) && !fokus.checkVisibility()) el('kabar').focus({ preventScroll: true });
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

  /** Pesanan yang balasannya hilang ternyata tercatat. */
  function kabarkanMasuk(p: PesananHari, { isi }: Ragu) {
    ragu = null;
    if (pilihan && tandaPesanan(hari, pilihan) === tandaIsi(isi)) pilihan = null;
    if (nama.value === isi.nama) nama.value = wa.value = '';
    if (!pilihan && isi.tanggal === hari && data?.pesanan.some((x) => x.id === p.id)) terbuka = p.id;
    const lapangan = data?.gor.lapangan.find((l) => l.id === p.lapangan_id)?.nama ?? '';
    kabar(`Pesanan ${p.nama}, ${lapangan} ${labelTanggal(isi.tanggal)} ${jam(isi.mulai)}–${jam(isi.selesai)}, ternyata sudah masuk. ${raguDiganti ? 'Batalkan bila tidak jadi dipakai.' : 'Tidak perlu dicatat lagi.'}`);
  }

  async function ambil(gor: Gor): Promise<Hari> {
    const tanggal = hari;
    // Untuk tanggal lama pun jadwal hari ini diminta, karena hanya server yang tahu pasti demonya masih berlaku.
    const [j, pesanan] = await Promise.all([jadwal(gor.kode, tanggal < kini ? kini : tanggal), pesananHari(tanggal)]);
    const r = ragu;
    const masuk = r ? cariTelepon(r.isi.tanggal === tanggal ? pesanan : await pesananHari(r.isi.tanggal), r) : undefined;
    return { tanggal, gor, jadwal: j.tanggal === tanggal ? j : null, pesanan, ragu: r, masuk };
  }

  /** false bila datanya sudah tidak cocok dengan layar dan harus dilewatkan. */
  function terima(baru: Hari) {
    if (baru.tanggal !== hari || mengirim) return false;
    const lama = data?.tanggal === hari ? pesananTerbuka() : undefined;
    const pertama = !data;
    data = baru;
    gagal = false;

    if (ragu && baru.ragu === ragu) {
      if (baru.masuk) kabarkanMasuk(baru.masuk, ragu);
      else if (!raguDicek) {
        raguDicek = true;
        kabar(BELUM_MASUK);
      }
    }
    const p = pesananTerbuka();
    if (lama && p && (lama.status !== p.status || lama.lunas !== p.lunas)) {
      kabar(p.status === 'batal' ? `Pesanan ${p.nama} sudah dibatalkan.` : `Pesanan ${p.nama} sekarang ${p.lunas ? 'lunas' : 'belum lunas'}.`);
    }
    const alasan = pilihan && (baru.jadwal ? alasanLepas(baru.jadwal, pilihan) : 'JAM_LEWAT');
    if (alasan) {
      pilihan = null;
      kabar(`${pesanGalat(alasan)}${nama.value ? ' Nama dan nomornya masih tersimpan di formulir.' : ''}`);
    }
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

  /** Mencari pesanan yang balasannya hilang. true bila ternyata sudah masuk. */
  async function periksaRagu() {
    if (!ragu) return false;
    const { tanggal } = ragu.isi;
    const semua = await pesananHari(tanggal);
    const masuk = cariTelepon(semua, ragu);
    raguDicek = true;
    if (!masuk) return false;
    if (data?.tanggal === tanggal) data = { ...data, pesanan: semua };
    kabarkanMasuk(masuk, ragu);
    return true;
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
  function gagalKirim(kode: string) {
    if (kode === 'NAMA_TIDAK_SAH' || kode === 'WA_TIDAK_SAH') {
      const isian = kode === 'NAMA_TIDAK_SAH' ? nama : wa;
      tandai(isian, pesanGalat(kode));
      isian.focus();
    } else kabar(pesanGalat(kode === 'JAM_TIDAK_SAH' ? 'JAM_HILANG' : kode));
    if (['JAM_TERISI', 'JAM_LEWAT', 'JAM_TIDAK_SAH', 'TANGGAL_TIDAK_SAH', 'LIBUR'].includes(kode)) pilihan = null;
  }

  // pesan_telepon tidak punya token: bila balasannya hilang, daftar pesanan diperiksa dulu sebelum boleh dikirim lagi.
  async function kirim() {
    if (mengirim) return;
    if (!pilihan || !data) return kabar('Pilih jam kosong dulu di jadwal.');
    if (!isianSah()) return;
    const isi = { lapangan: pilihan.lapanganId, tanggal: hari, mulai: pilihan.mulai, selesai: pilihan.selesai, nama: nama.value, wa: wa.value };
    const dikenal = new Set(data.pesanan.map((p) => p.id));
    const sudahDicek = raguDicek;
    let terkirim = false;
    mulaiKirim();
    try {
      if (ragu) {
        if (await periksaRagu()) return;
        if (!sudahDicek) return kabar(BELUM_MASUK);
      }
      terkirim = true;
      const p = await pesanTelepon(isi);
      // Pengiriman lama untuk jam lain masih bisa tiba terlambat, jadi tetap diingat.
      if (ragu && tandaIsi(ragu.isi) === tandaIsi(isi)) ragu = null;
      raguDiganti = !!ragu;
      pilihan = null;
      nama.value = wa.value = '';
      kabar(`Pesanan ${p.nama} tercatat, ${labelTanggal(p.tanggal)} ${jam(p.mulai)}–${jam(p.selesai)}, ${rupiah(p.total)}. Kode ${p.kode}.`);
    } catch (galat) {
      const kode = induk.tolak(galat);
      if (!kode) return;
      if (kode === 'LAYANAN_MATI') {
        if (terkirim) {
          ragu = { isi, dikenal };
          raguDicek = raguDiganti = false;
          kabar('Belum ada balasan. Memeriksa apakah pesanannya masuk…');
          await putuskanRagu();
        } else kabar(BELUM_PASTI);
      } else if (kode === 'JAM_TERISI' && ragu && (await periksaRagu().catch(() => false))) {
        // yang mengisi jam itu ternyata pengiriman sebelumnya
      } else gagalKirim(kode);
    } finally {
      selesaiKirim();
    }
  }

  async function putuskanRagu() {
    el('kirim').textContent = 'Memeriksa…';
    try {
      if (!(await periksaRagu())) kabar(BELUM_MASUK);
    } catch (galat) {
      if (induk.tolak(galat)) kabar(BELUM_PASTI);
    }
  }

  async function ubah(aksi: AksiPesanan, tombol: HTMLElement) {
    const p = pesananTerbuka();
    if (!p || mengirim) return;
    mengirim = true;
    kabar('');
    gambar();
    tombol.textContent = 'Menyimpan…';
    tombol.setAttribute('aria-disabled', 'true');
    try {
      await ubahPesanan(p.id, aksi);
      if (aksi === 'batal') {
        p.status = 'batal';
        terbuka = null;
        kabar(`Pesanan ${p.nama} dibatalkan.`);
      } else {
        p.lunas = aksi === 'lunas';
        kabar(p.lunas ? 'Ditandai lunas.' : 'Ditandai belum lunas.');
      }
    } catch (galat) {
      const kode = induk.tolak(galat);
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
  loncat.addEventListener('change', () => {
    if (!loncat.value) return;
    if (!loncat.validity.valid) return kabar(`Pilih tanggal sampai ${labelTanggal(loncat.max)}.`);
    pilihTanggal(loncat.value);
    tampakkanTanggal();
  });
  loncat.addEventListener('blur', () => (loncat.value = hari));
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
    const ya = await tanyakan(el('d-yakin'), `Batalkan pesanan ${p.nama}? Pesanan yang batal tidak bisa diaktifkan lagi.${p.lunas ? ' Pesanan ini sudah lunas, jadi uangnya perlu Anda kembalikan sendiri.' : ''}`);
    el('d-batal').focus();
    if (ya && terbuka === p.id) ubah('batal', el('d-batal'));
  });

  gambarTanggal();
  return { ambil, terima, gantiHari, tampil: () => !!data, gagalMuat: () => ((gagal = true), gambar()) };
}
