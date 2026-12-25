import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { kodeGalat } from './galat.mjs';
import { hariIni } from './waktu.mjs';

// Tanggal selalu 'YYYY-MM-DD' menurut Jakarta, dan jam selesai tidak ikut dipakai.

export type Jadwal = {
  nama: string;
  tanggal: string;
  libur: boolean;
  bayar_online: boolean;
  jam_buka: number;
  jam_tutup: number;
  lapangan: { id: string; nama: string; jam: JamJadwal[] }[];
};
export type JamJadwal = { jam: number; harga: number; keadaan: 'kosong' | 'terisi' | 'lewat' };

export type Metode = 'tempat' | 'online';

export type Pesanan = {
  kode: string;
  gor: string;
  gor_kode: string;
  lapangan: string;
  tanggal: string;
  mulai: number;
  selesai: number;
  nama: string;
  total: number;
  status: 'aktif' | 'batal';
  lunas: boolean;
  bisa_batal: boolean;
  metode: Metode;
  kode_bayar: string | null;
  /** Menurut server. 0 = batal karena waktu bayarnya habis, null = tidak ada batas. */
  sisa_detik: number | null;
};

/** Yang boleh dilihat siapa pun yang memindai QR. `sisa_detik` null bila sudah lunas atau dibatalkan. */
export type Bayar = {
  gor: string;
  lapangan: string;
  tanggal: string;
  mulai: number;
  selesai: number;
  total: number;
  keadaan: 'menunggu' | 'lunas' | 'habis' | 'batal';
  sisa_detik: number | null;
};

export type PesananHari = {
  id: string;
  kode: string;
  lapangan_id: string;
  jam_mulai: number;
  jam_selesai: number;
  nama: string;
  wa: string | null;
  total: number;
  asal: 'online' | 'telepon';
  metode: Metode;
  status: 'aktif' | 'batal';
  lunas: boolean;
  /** Terisi selama menunggu bayar, dan tetap terisi bila batal karena waktunya habis. */
  batas_bayar: string | null;
};

export type IsiPesanan = { lapangan: string; tanggal: string; mulai: number; selesai: number; nama: string; wa: string };
export type AksiPesanan = 'batal' | 'lunas' | 'belum_lunas';

export type IsiGor = { nama: string; jam_buka: number; jam_tutup: number; ramai_mulai: number; ramai_selesai: number };
export type IsiLapangan = { nama: string; harga_biasa: number; harga_ramai: number; aktif: boolean };
export type Lapangan = IsiLapangan & { id: string; urutan: number };
/** `kedaluwarsa` null berarti GOR tetap; `libur` berisi tanggal. */
export type Gor = IsiGor & { id: string; kode: string; kedaluwarsa: string | null; lapangan: Lapangan[]; libur: string[] };

export type Ringkasan = { pendapatan: number; jumlah: number; per_jam: { jam: number; terpesan: number }[] };

/** Satu-satunya galat dari file ini. `kode` untuk pesanGalat(), galat aslinya di `cause`. */
export class GalatLapang extends Error {
  readonly kode: string;
  constructor(kode: string, cause?: unknown) {
    super(kode, { cause });
    this.name = 'GalatLapang';
    this.kode = kode;
  }
}

let klienBersama: SupabaseClient | undefined;

// Dibuat saat pertama dipakai, supaya situs bisa di-build tanpa pengaturan.
function klien() {
  try {
    return (klienBersama ??= createClient(import.meta.env.PUBLIC_SUPABASE_URL, import.meta.env.PUBLIC_SUPABASE_KEY, {
      auth: { detectSessionInUrl: false }, // bagian # di alamat dipakai untuk kode GOR dan token pesanan
    }));
  } catch (galat) {
    throw new GalatLapang('LAYANAN_MATI', galat);
  }
}

const BATAS_TUNGGU = 10_000;

/** Menunggu paling lama 10 detik, dan menjadikan setiap penolakan GalatLapang. */
async function tunggu<T>(permintaan: PromiseLike<T>): Promise<T> {
  let pewaktu: ReturnType<typeof setTimeout> | undefined;
  const batas = new Promise<never>((_, tolak) => {
    pewaktu = setTimeout(() => tolak(new GalatLapang('LAYANAN_MATI', new Error('Tidak ada balasan'))), BATAS_TUNGGU);
  });
  try {
    return await Promise.race([permintaan, batas]);
  } catch (galat) {
    throw galat instanceof GalatLapang ? galat : new GalatLapang(kodeGalat(galat as Error), galat);
  } finally {
    clearTimeout(pewaktu);
  }
}

type Balasan = { data: unknown; error: Parameters<typeof kodeGalat>[0] | null; status?: number };

async function ambil<T>(permintaan: PromiseLike<Balasan>): Promise<T> {
  const { data, error, status } = await tunggu(permintaan);
  if (error) throw new GalatLapang(kodeGalat(error, error.status ?? status), error);
  return data as T;
}

const panggil = async <T>(fungsi: string, isi?: object) => ambil<T>(klien().rpc(fungsi, isi));

// Untuk pemesan.

export const jadwal = (kode: string, tanggal: string) => panggil<Jadwal>('jadwal', { p_kode: kode, p_tanggal: tanggal });

const isiPesanan = (isi: IsiPesanan) => ({
  p_lapangan: isi.lapangan,
  p_tanggal: isi.tanggal,
  p_mulai: isi.mulai,
  p_selesai: isi.selesai,
  p_nama: isi.nama,
  p_wa: isi.wa,
});

/** Aman diulang dengan token yang sama: pesanannya tetap satu. */
export const pesan = (kode: string, token: string, isi: IsiPesanan & { metode?: Metode }) =>
  panggil<Pesanan>('pesan', { p_kode: kode, p_token: token, ...isiPesanan(isi), p_metode: isi.metode });

export const lihatPesanan = (token: string) => panggil<Pesanan>('lihat_pesanan', { p_token: token });
export const batalkanPesanan = (token: string) => panggil<Pesanan>('batalkan_pesanan', { p_token: token });

export const lihatBayar = (kode: string) => panggil<Bayar>('lihat_bayar', { p_kode: kode });
/** Hanya simulasi, tanpa uang. Aman diulang: lunasnya tetap sekali. */
export const bayarSimulasi = (kode: string) => panggil<Bayar>('bayar_simulasi', { p_kode: kode });

let penutupan: Promise<unknown> = Promise.resolve();

/**
 * Memanggil `saatBerubah` dengan tanggal yang berubah, atau null bila semua tanggal perlu dimuat ulang
 * (pengaturan GOR berubah, atau baru tersambung lagi). Satu kode cukup dipantau sekali per halaman.
 */
export function pantau(kode: string, saatBerubah: (tanggal: string | null) => void): () => void {
  const k = klien();
  let berhenti = false;
  let pernahTersambung = false;
  let saluran: ReturnType<SupabaseClient['channel']> | undefined;

  // Selama saluran lama masih ditutup, supabase-js memberikan saluran itu lagi untuk kode yang sama.
  penutupan.then(() => {
    if (berhenti) return;
    saluran = k
      .channel(`gor:${kode}`)
      .on('broadcast', { event: 'berubah' }, ({ payload }) => {
        if (!berhenti) saatBerubah(payload?.tanggal ?? null);
      })
      .subscribe((status) => {
        if (berhenti || status !== 'SUBSCRIBED') return;
        if (pernahTersambung) saatBerubah(null);
        pernahTersambung = true;
      });
  });

  return () => {
    if (berhenti) return;
    berhenti = true;
    if (saluran) penutupan = k.removeChannel(saluran).catch(() => {});
  };
}

// Masuk dan keluar.

async function sesiSekarang() {
  const { data, error } = await tunggu(klien().auth.getSession());
  // Gangguan dan batas percobaan tidak membuktikan sesinya tidak berlaku, jadi jangan diganti login anonim.
  // Galat lain berarti server menolak sesi itu, dan supabase-js sudah membuangnya.
  const kode = error && kodeGalat(error);
  if (kode === 'LAYANAN_MATI' || kode === 'TERLALU_SERING') throw new GalatLapang(kode, error);
  return data.session;
}

/** null bila belum masuk. */
export async function sesiMasuk(): Promise<{ anonim: boolean } | null> {
  const sesi = await sesiSekarang();
  return sesi && { anonim: !!sesi.user.is_anonymous };
}

const masukAnonim = () => ambil<unknown>(klien().auth.signInAnonymously());

export async function masuk(email: string, sandi: string): Promise<void> {
  await ambil(klien().auth.signInWithPassword({ email, password: sandi }));
}

/** Memakai sesi yang ada; bila tidak ada, masuk sebagai pengunjung anonim. */
export async function masukDemo(): Promise<void> {
  if (!(await sesiSekarang())) await masukAnonim();
}

export async function keluar(): Promise<void> {
  // Galat yang dikembalikan diabaikan: sesi di perangkat ini sudah terhapus, hanya server yang belum tahu.
  await tunggu(klien().auth.signOut({ scope: 'local' }));
}

// Untuk pemilik.

const PENGGUNA_HILANG = ['BUKAN_PEMILIK', 'user_not_found', 'session_not_found'];

/** Mengembalikan kode GOR. Sesi anonim yang penggunanya sudah dihapus server diganti sekali dengan yang baru. */
export async function buatDemo(): Promise<string> {
  const sesiLama = await sesiSekarang();
  if (!sesiLama) await masukAnonim();
  try {
    return await panggil<string>('buat_demo');
  } catch (galat) {
    if (!sesiLama?.user.is_anonymous || !(galat instanceof GalatLapang) || !PENGGUNA_HILANG.includes(galat.kode)) throw galat;
    const sesi = await sesiSekarang(); // tab lain bisa saja baru masuk dengan email
    if (sesi && !sesi.user.is_anonymous) throw galat;
    if (sesi) await keluar();
    await masukAnonim();
    return panggil<string>('buat_demo');
  }
}

export const pesanTelepon = (isi: IsiPesanan) => panggil<Pesanan>('pesan_telepon', isiPesanan(isi));
export const ubahPesanan = (id: string, aksi: AksiPesanan) => panggil<void>('ubah_pesanan', { p_id: id, p_aksi: aksi });
export const ringkasan = (senin: string) => panggil<Ringkasan>('ringkasan', { p_senin: senin });

/** GOR milik pengguna yang masuk, juga yang sudah kedaluwarsa tetapi belum dihapus; null bila tidak ada. */
export async function gorSaya(): Promise<Gor | null> {
  const gor = await ambil<(Omit<Gor, 'libur'> & { libur: { tanggal: string }[] }) | null>(
    klien()
      .from('gor')
      .select(
        'id, kode, nama, jam_buka, jam_tutup, ramai_mulai, ramai_selesai, kedaluwarsa, ' +
          'lapangan(id, nama, urutan, harga_biasa, harga_ramai, aktif), libur(tanggal)',
      )
      .order('urutan', { referencedTable: 'lapangan' })
      .order('tanggal', { referencedTable: 'libur' })
      .maybeSingle(),
  );
  return gor && { ...gor, libur: gor.libur.map((l) => l.tanggal) };
}

async function idGorSaya() {
  const gor = await ambil<{ id: string } | null>(klien().from('gor').select('id').maybeSingle());
  if (!gor) throw new GalatLapang('BUKAN_PEMILIK');
  return gor.id;
}

// RLS menyembunyikan baris milik orang lain tanpa galat, jadi hasil kosong berarti ditolak.
async function perbarui(tabel: 'gor' | 'lapangan', id: string, isi: object) {
  const baris = await ambil<unknown[]>(klien().from(tabel).update(isi).eq('id', id).select('id'));
  if (!baris.length) throw new GalatLapang('BUKAN_PEMILIK');
}

export const simpanGor = async (isi: Partial<IsiGor>) => perbarui('gor', await idGorSaya(), isi);
export const simpanLapangan = (id: string, isi: Partial<IsiLapangan>) => perbarui('lapangan', id, isi);

export async function aturLibur(tanggal: string, libur: boolean): Promise<void> {
  const baris = { gor_id: await idGorSaya(), tanggal };
  const tabel = klien().from('libur');
  await ambil(libur ? tabel.upsert(baris, { ignoreDuplicates: true }) : tabel.delete().match(baris));
}

export const pesananHari = async (tanggal: string) =>
  ambil<PesananHari[]>(
    klien()
      .from('pesanan')
      .select('id, kode, lapangan_id, jam_mulai, jam_selesai, nama, wa, total, asal, metode, status, lunas, batas_bayar')
      .eq('tanggal', tanggal)
      .order('jam_mulai'),
  );

/** Jumlah pesanan aktif mulai hari ini di satu tanggal, di satu lapangan, atau yang keluar dari jam buka. */
export function hitungPesanan(di: { tanggal: string } | { lapangan: string } | { buka: number; tutup: number }): Promise<number> {
  const semua = klien().from('pesanan').select('id', { count: 'exact' }).eq('status', 'aktif').gte('tanggal', hariIni());
  const cocok =
    'tanggal' in di ? semua.eq('tanggal', di.tanggal)
    : 'lapangan' in di ? semua.eq('lapangan_id', di.lapangan)
    : semua.or(`jam_mulai.lt.${di.buka},jam_selesai.gt.${di.tutup}`);
  return ambil<number>(cocok.limit(1).then((b) => ({ ...b, data: b.count }))); // cukup jumlahnya, bukan barisnya
}
