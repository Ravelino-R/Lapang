// Alamat dan kunci Supabase dari environment. Berhenti dengan pesan jelas bila kosong, atau bila kuncinya rahasia.
// Nilainya tidak pernah ditulis ke layar. Bisa juga dijalankan sendiri: node uji/kunci.mjs
export const url = process.env.PUBLIC_SUPABASE_URL?.trim();
export const kunci = process.env.PUBLIC_SUPABASE_KEY?.trim();

function kunciRahasia(k) {
  if (k.startsWith('sb_secret_')) return true;
  try {
    return JSON.parse(Buffer.from(k.split('.')[1], 'base64url')).role === 'service_role';
  } catch {
    return false;
  }
}

function masalah() {
  const kosong = Object.entries({ PUBLIC_SUPABASE_URL: url, PUBLIC_SUPABASE_KEY: kunci }).filter(([, isi]) => !isi).map(([nama]) => nama);
  if (kosong.length) {
    return `${kosong.join(' dan ')} belum diisi. Di komputer: ikuti docs/siapkan-supabase.md. Di GitHub: Settings > Secrets and variables > Actions > Variables.`;
  }
  if (kunciRahasia(kunci)) {
    return 'PUBLIC_SUPABASE_KEY berisi kunci rahasia. Ganti dengan Publishable key (sb_publishable_...), lihat docs/siapkan-supabase.md. Bila kunci rahasia itu sempat tersimpan di GitHub, cabut dari dashboard Supabase.';
  }
}

const teks = masalah();
if (teks) {
  console.error(teks);
  process.exit(1);
}
