import { aturLibur, hitungPesanan, simpanGor, simpanLapangan, type Gor, type IsiGor, type IsiLapangan, type Lapangan } from '../lib/api';
import { bacaHarga, periksaGor, periksaLapangan, tulisHarga } from '../lib/pengaturan.mjs';
import { pesanGalat, rapikanNama } from '../lib/teks.mjs';
import { hariIni, labelTanggal } from '../lib/waktu.mjs';
import type { Induk } from './pemilik';
import { buat, el, tandai, tanyakan } from './tampilan';

type Isian = HTMLInputElement | HTMLSelectElement;

const JAM = ['jam_buka', 'jam_tutup', 'ramai_mulai', 'ramai_selesai'] as const;
const HARGA = ['harga_biasa', 'harga_ramai'] as const;

const nilai = (i: Isian) => (i.type === 'checkbox' ? String((i as HTMLInputElement).checked) : i.value);
const beda = (i: Isian) => nilai(i) !== i.dataset.dasar;

/** Mengisi dari server. Isian yang sedang diubah dan belum disimpan dibiarkan. */
function isiDariServer(i: Isian, baru: string) {
  if (i.dataset.dasar === undefined || !beda(i)) {
    if (i.type === 'checkbox') (i as HTMLInputElement).checked = baru === 'true';
    else if (i.value !== baru) i.value = baru;
  }
  i.dataset.dasar = baru;
}

const alasanGagal = (kode: string) =>
  kode === 'LAYANAN_MATI' ? 'belum pasti tersimpan karena tidak ada balasan. Simpan lagi, itu aman.' : `gagal tersimpan. ${pesanGalat(kode)}`;

/** Galat tiap isian, dan fokus ke yang pertama. true bila semuanya sah. */
function tampilkanGalat(isian: Record<string, Isian>, galat: Record<string, string>) {
  for (const [nama, i] of Object.entries(isian)) if (el(`${i.id}-galat`)) tandai(i, galat[nama] ?? '');
  const salah = Object.keys(isian).find((n) => galat[n]);
  if (salah) isian[salah].focus();
  return !salah;
}

export function pasangAtur(induk: Induk) {
  /** Satu bagian yang disimpan sendiri: tombolnya sibuk selama `kerja`, hasilnya ditulis di bawahnya. */
  function bagian(id: string, kerja: (kabar: (teks: string) => void) => Promise<void>) {
    const wadah = el<HTMLFormElement>(id);
    const tombol = wadah.querySelector<HTMLButtonElement>('button:not([type])')!;
    const yakin = el(`${id}-yakin`);
    const kabar = (teks: string) => (el(`${id}-kabar`).textContent = teks);
    let sibuk = false;
    let menulis = false; // false selama baru memeriksa, jadi pasti belum ada yang tersimpan

    // Isian berubah: pertanyaan dan hasil simpan yang lama tidak berlaku lagi.
    wadah.addEventListener('input', () => {
      if (sibuk) return;
      yakin.hidden = true;
      kabar('');
    });

    async function jalankan(kerjanya = kerja) {
      if (sibuk) return;
      sibuk = true;
      menulis = kerjanya !== kerja;
      yakin.hidden = true;
      kabar('');
      const teks = tombol.textContent;
      tombol.textContent = 'Menyimpan…';
      tombol.setAttribute('aria-disabled', 'true');
      try {
        await kerjanya(kabar);
      } catch (galat) {
        const kode = induk.tolak(galat);
        if (!kode) return;
        if (menulis) kabar(`Perubahan ini ${alasanGagal(kode)}`);
        else kabar(`Belum disimpan. ${kode === 'LAYANAN_MATI' ? 'Pesanan yang terdampak belum bisa diperiksa. Periksa internet Anda, lalu simpan lagi.' : pesanGalat(kode)}`);
      } finally {
        sibuk = false;
        tombol.textContent = teks;
        tombol.removeAttribute('aria-disabled');
      }
    }

    wadah.addEventListener('submit', (e) => {
      e.preventDefault();
      jalankan();
    });

    /** Bila ada pesanan yang terdampak, menunggu jawaban pemilik dulu, baru `lanjut` dijalankan. */
    async function simpanBila(jumlah: number, keterangan: string, lanjut: (kabar: (teks: string) => void) => Promise<void>) {
      if (!jumlah) {
        menulis = true;
        return lanjut(kabar);
      }
      tanyakan(yakin, `${jumlah} pesanan tetap berlaku. ${keterangan}`).then((ya) => {
        tombol.focus();
        if (ya) jalankan(lanjut);
      });
    }
    return { jalankan, simpanBila };
  }

  const selesaiSimpan = () => {
    induk.gugurkan();
    induk.muat();
  };

  // Nama, jam buka, dan jam ramai.

  const isianGor = Object.fromEntries(['nama', ...JAM].map((n) => [n, el<Isian>(`g-${n}`)])) as Record<keyof IsiGor, Isian>;

  const gor = bagian('atur-gor', async (kabar) => {
    isianGor.nama.value = rapikanNama(isianGor.nama.value);
    const isi = { nama: isianGor.nama.value, ...Object.fromEntries(JAM.map((n) => [n, +isianGor[n].value])) } as IsiGor;
    if (!tampilkanGalat(isianGor, periksaGor(isi))) return;
    const ubah = Object.fromEntries(Object.entries(isi).filter(([n]) => beda(isianGor[n as keyof IsiGor]))) as Partial<IsiGor>;
    if (!Object.keys(ubah).length) return void kabar('Tidak ada yang berubah.');

    const jamBerubah = 'jam_buka' in ubah || 'jam_tutup' in ubah;
    const terdampak = jamBerubah ? await hitungPesanan({ buka: isi.jam_buka, tutup: isi.jam_tutup }) : 0;
    await gor.simpanBila(terdampak, 'Jamnya di luar jam buka baru, tetapi tidak dibatalkan dan tetap terlihat di Jadwal.', async (kabar) => {
      await simpanGor(ubah);
      for (const [n, v] of Object.entries(ubah)) isianGor[n as keyof IsiGor].dataset.dasar = String(v);
      kabar('Tersimpan.');
      selesaiSimpan();
    });
  });

  // Lapangan.

  const baris = new Map<string, Record<keyof IsiLapangan, Isian>>();

  function susunLapangan(semua: Lapangan[]) {
    if (semua.map((l) => l.id).join() === [...baris.keys()].join()) return;
    baris.clear();
    el('daftar-lapangan').replaceChildren(
      ...semua.map((l, n) => {
        const isi = el<HTMLTemplateElement & HTMLElement>('contoh-lapangan').content.cloneNode(true) as DocumentFragment;
        const isian = {} as Record<keyof IsiLapangan, Isian>;
        for (const i of isi.querySelectorAll<HTMLInputElement>('input')) {
          const nama = i.name as keyof IsiLapangan;
          i.id = `l${n}-${nama}`;
          isian[nama] = i;
          const galat = i.closest('label')!.parentElement!.querySelector('.galat');
          if (galat && nama !== 'aktif') {
            galat.id = `${i.id}-galat`;
            i.setAttribute('aria-describedby', galat.id);
          }
        }
        baris.set(l.id, isian);
        return isi;
      }),
    );
  }

  const lapangan = bagian('atur-lapangan', async (kabar) => {
    type Ubahan = { id: string; nama: string; isi: Partial<IsiLapangan>; isian: Record<keyof IsiLapangan, Isian> };
    const ubahan: Ubahan[] = [];
    let sah = true;
    for (const [id, isian] of baris) {
      isian.nama.value = rapikanNama(isian.nama.value);
      const [harga_biasa, harga_ramai] = HARGA.map((n) => bacaHarga(isian[n].value));
      const galat = periksaLapangan({ nama: isian.nama.value, harga_biasa, harga_ramai });
      // Fokus ke galat pertama saja, tetapi semua galat ditulis.
      const fokus = document.activeElement as HTMLElement;
      if (!tampilkanGalat(isian, galat)) {
        if (!sah) fokus.focus();
        sah = false;
        continue;
      }
      for (const n of HARGA) isian[n].value = tulisHarga(bacaHarga(isian[n].value)!);
      const semua: IsiLapangan = { nama: isian.nama.value, harga_biasa: harga_biasa!, harga_ramai: harga_ramai!, aktif: nilai(isian.aktif) === 'true' };
      const isi = Object.fromEntries(Object.entries(semua).filter(([n]) => beda(isian[n as keyof IsiLapangan]))) as Partial<IsiLapangan>;
      if (Object.keys(isi).length) ubahan.push({ id, nama: semua.nama, isi, isian });
    }
    if (!sah) return;
    if (!ubahan.length) return void kabar('Tidak ada yang berubah.');

    const ditutup = ubahan.filter((u) => u.isi.aktif === false);
    const jumlah = await Promise.all(ditutup.map((u) => hitungPesanan({ lapangan: u.id })));
    const terdampak = ditutup.filter((_, i) => jumlah[i]).map((u) => u.nama);
    const total = jumlah.reduce((a, b) => a + b, 0);
    await lapangan.simpanBila(total, `${terdampak.join(' dan ')} tidak bisa dipesan lagi, tetapi pesanan yang ada tidak dibatalkan.`, async (kabar) => {
      // Tiap lapangan disimpan sendiri, jadi hasilnya juga dilaporkan sendiri-sendiri.
      const berhasil: string[] = [];
      const gagal: string[] = [];
      for (const { id, nama, isi, isian } of ubahan) {
        try {
          await simpanLapangan(id, isi);
          for (const [n, v] of Object.entries(isi)) {
            isian[n as keyof IsiLapangan].dataset.dasar = n.startsWith('harga') ? tulisHarga(v as number) : String(v);
          }
          induk.gugurkan();
          berhasil.push(nama);
        } catch (galat) {
          const kode = induk.tolak(galat);
          if (!kode) return;
          gagal.push(`${nama} ${alasanGagal(kode)}`);
        }
      }
      kabar([berhasil.length ? `${berhasil.join(', ')} tersimpan.` : '', ...gagal].filter(Boolean).join(' '));
      selesaiSimpan();
    });
  });

  // Hari libur.

  const tanggal = el<HTMLInputElement>('libur-tanggal');
  let daftar: string[] = [];

  function gambarLibur() {
    tanggal.min = hariIni();
    const tampil = daftar.filter((t) => t >= hariIni());
    const ul = el('daftar-libur');
    el('tanpa-libur').hidden = tampil.length > 0;
    if ([...ul.children].map((c) => (c as HTMLElement).dataset.tanggal).join() === tampil.join()) return;
    const fokus = (document.activeElement as HTMLElement).dataset.hapus;
    ul.replaceChildren(
      ...tampil.map((t) => {
        const li = buat('li');
        li.dataset.tanggal = t;
        const label = `${labelTanggal(t)} ${t.slice(0, 4)}`;
        const hapus = buat('button', 'kecil', 'Hapus') as HTMLButtonElement;
        hapus.type = 'button';
        hapus.dataset.hapus = t;
        hapus.setAttribute('aria-label', `Hapus libur ${label}`);
        li.append(buat('span', '', label), hapus);
        return li;
      }),
    );
    if (fokus) (ul.querySelector<HTMLElement>(`[data-hapus="${fokus}"]`) ?? tanggal).focus({ preventScroll: true });
  }

  const ubahLibur = (t: string, jadiLibur: boolean) => async (kabar: (teks: string) => void) => {
    await aturLibur(t, jadiLibur);
    daftar = jadiLibur ? [...new Set([...daftar, t])].sort() : daftar.filter((x) => x !== t);
    if (jadiLibur && tanggal.value === t) tanggal.value = '';
    gambarLibur();
    kabar(jadiLibur ? `${labelTanggal(t)} menjadi hari libur.` : `${labelTanggal(t)} dibuka lagi.`);
    selesaiSimpan();
  };

  const libur = bagian('atur-libur', async () => {
    const t = tanggal.value;
    const galat = !t || t < hariIni() ? 'Pilih tanggal mulai hari ini.' : daftar.includes(t) ? 'Tanggal itu sudah libur.' : '';
    tandai(tanggal, galat);
    if (galat) return tanggal.focus();
    await libur.simpanBila(await hitungPesanan({ tanggal: t }), `Pesanan di ${labelTanggal(t)} tidak dibatalkan. Hubungi pemesannya bila perlu.`, ubahLibur(t, true));
  });

  el('daftar-libur').addEventListener('click', (e) => {
    const t = (e.target as HTMLElement).dataset.hapus;
    if (t) libur.jalankan(ubahLibur(t, false));
  });

  return {
    terima(g: Gor) {
      isiDariServer(isianGor.nama, g.nama);
      for (const n of JAM) isiDariServer(isianGor[n], String(g[n]));
      susunLapangan(g.lapangan);
      for (const l of g.lapangan) {
        const isian = baris.get(l.id)!;
        isian.nama.closest('fieldset')!.setAttribute('aria-label', l.nama);
        isiDariServer(isian.nama, l.nama);
        isiDariServer(isian.aktif, String(l.aktif));
        for (const n of HARGA) isiDariServer(isian[n], tulisHarga(l[n]));
      }
      daftar = g.libur;
      gambarLibur();
    },
  };
}
