import { susunQr, type Titik } from '../lib/qr.mjs';

const TEPI = 4; // ruang kosong di sekeliling QR, dalam petak

function bentuk(nama: string, isi: Record<string, string | number>) {
  const e = document.createElementNS('http://www.w3.org/2000/svg', nama);
  for (const [n, v] of Object.entries(isi)) e.setAttribute(n, String(v));
  return e;
}

const BULAT = 0.35;

/** Satu petak penuh; hanya sudut luarnya yang membulat, jadi petak yang bersebelahan menyatu. */
function petak([x, y, bulat]: Titik) {
  const [a, b, c, d] = bulat.map((ya) => (ya ? BULAT : 0));
  const busur = (r: number, dx: number, dy: number) => (r ? `a${r} ${r} 0 0 1 ${dx} ${dy}` : '');
  return `M${x + a} ${y}H${x + 1 - b}${busur(b, b, b)}V${y + 1 - c}${busur(c, -c, c)}H${x + d}${busur(d, -d, -d)}V${y + a}${busur(a, a, -a)}z`;
}

/** Dengan ruang di tengah untuk kok. Warnanya mengikuti `color`. */
export function gambarQr(alamat: string) {
  const { lebar, titik, penanda } = susunQr(alamat);
  const sisi = lebar + 2 * TEPI;
  const svg = bentuk('svg', { viewBox: `${-TEPI} ${-TEPI} ${sisi} ${sisi}`, role: 'img', 'aria-label': 'Kode QR yang membuka Dompet Main-main' });
  svg.append(
    bentuk('path', { d: titik.map(petak).join(''), fill: 'currentColor' }),
    ...penanda.flatMap(([x, y]) => [
      bentuk('rect', { x: x + 0.5, y: y + 0.5, width: 6, height: 6, rx: 1.6, fill: 'none', stroke: 'currentColor' }),
      bentuk('rect', { x: x + 2, y: y + 2, width: 3, height: 3, rx: 0.8, fill: 'currentColor' }),
    ]),
  );
  return svg;
}
