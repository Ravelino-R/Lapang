import { muatUlangSaatKembali, pasangTombolDemo } from './demo';
import { el, tampilkan } from './tampilan';

pasangTombolDemo();
muatUlangSaatKembali();
el('mati-ulang').addEventListener('click', () => tampilkan('utama'));
