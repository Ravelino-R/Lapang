const KUNCI = 'lapang-tab'; // bukan di alamat: bagian # sudah dipakai kode GOR

/** Tab dengan tombol panah. Pilihannya bertahan saat halaman dimuat ulang. */
export function pasangTab(deret: HTMLElement, saatPindah: (id: string) => void) {
  const semua = [...deret.querySelectorAll<HTMLElement>('[role=tab]')];
  const panel = (t: HTMLElement) => document.getElementById(t.getAttribute('aria-controls')!)!;

  function pilih(tujuan: HTMLElement) {
    for (const t of semua) {
      t.setAttribute('aria-selected', String(t === tujuan));
      t.tabIndex = t === tujuan ? 0 : -1;
      panel(t).hidden = t !== tujuan;
    }
    try {
      sessionStorage.setItem(KUNCI, tujuan.id);
    } catch {} // penyimpanan diblokir: tabnya saja yang tidak diingat
    saatPindah(tujuan.id);
  }

  deret.addEventListener('click', (e) => {
    const t = (e.target as HTMLElement).closest<HTMLElement>('[role=tab]');
    if (t) pilih(t);
  });
  deret.addEventListener('keydown', (e) => {
    const i = semua.indexOf(e.target as HTMLElement);
    const tujuan = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: -1 }[e.key];
    if (i < 0 || tujuan === undefined || e.altKey || e.ctrlKey || e.metaKey) return;
    e.preventDefault();
    const t = semua.at(tujuan % semua.length)!;
    pilih(t);
    t.focus();
  });

  let awal: string | null = null;
  try {
    awal = sessionStorage.getItem(KUNCI);
  } catch {}
  pilih(semua.find((t) => t.id === awal) ?? semua[0]);
}
