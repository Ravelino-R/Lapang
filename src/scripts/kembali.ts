// Dompet yang dibuka dari halaman pesanan di tab yang sama bisa kembali ke sana. Token pesanannya hanya disimpan
// di tab itu, jadi tidak ikut di alamat dompet dan tidak sampai ke orang yang memindai QR.
const KUNCI = 'lapang-kembali';

export function ingatPesanan(kodeBayar: string, token: string) {
  try {
    sessionStorage.setItem(KUNCI, JSON.stringify([kodeBayar, token]));
  } catch {} // tanpa penyimpanan, dompet hanya tidak menampilkan tombol kembali
}

/** Token pesanan untuk kode bayar ini, atau null bila dompetnya dibuka dari tempat lain. */
export function pesananAsal(kodeBayar: string): string | null {
  try {
    const [kode, token] = JSON.parse(sessionStorage.getItem(KUNCI) ?? '[]');
    return kode === kodeBayar ? token : null;
  } catch {
    return null;
  }
}
