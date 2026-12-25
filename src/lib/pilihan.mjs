const PALING_LAMA = 4; // jam

/** @typedef {{ lapanganId: string, mulai: number, selesai: number }} Pilihan jam `selesai` tidak ikut dipakai */

/**
 * Pilihan baru setelah satu jam diketuk. Jam selalu berurutan di satu lapangan.
 * @param {Pilihan | null} pilihan
 * @param {string} lapanganId
 * @param {number} jam
 * @param {(jam: number) => boolean} kosong apakah jam itu masih kosong di lapangan yang diketuk
 * @returns {Pilihan | null}
 */
export function ketuk(pilihan, lapanganId, jam, kosong) {
  if (!kosong(jam)) return pilihan;
  const baru = { lapanganId, mulai: jam, selesai: jam + 1 };
  if (pilihan?.lapanganId !== lapanganId) return baru;
  const { mulai, selesai } = pilihan;
  const lama = selesai - mulai;
  if (jam === mulai) return lama === 1 ? null : { ...pilihan, mulai: mulai + 1 };
  if (jam === selesai - 1) return { ...pilihan, selesai: jam };
  if (lama < PALING_LAMA && jam === selesai) return { ...pilihan, selesai: jam + 1 };
  if (lama < PALING_LAMA && jam === mulai - 1) return { ...pilihan, mulai: jam };
  return baru;
}
