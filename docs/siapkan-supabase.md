# Menyiapkan Supabase

Dikerjakan sekali oleh pemilik proyek. Nama menu bisa sedikit berbeda bila dashboard berubah.

1. **Buat akun dan proyek** di https://supabase.com/dashboard. Pilih paket Free dan region Asia-Pacific (server mana pun di wilayah itu cukup untuk demo). Simpan kata sandi database di pengelola kata sandi; situs ini tidak memerlukannya.
2. **Izinkan pengunjung tanpa akun:** Authentication → Sign In / Providers → nyalakan "Allow anonymous sign-ins", lalu simpan.
3. **Buat tabel dan aturannya:** buka SQL Editor. Tempel dan jalankan isi tiap berkas di `supabase/migrations/`, satu per satu dan berurutan:
   1. `0001_tabel.sql`
   2. `0002_fungsi.sql`
   3. `0003_hapus_terjadwal.sql`

   Berhenti pada galat pertama dan catat pesannya. Berkas 1 dan 2 hanya untuk database kosong, jangan dijalankan dua kali.
4. **Isi kunci publik:** salin `.env.example` menjadi `.env`. Ambil Project URL dan Publishable key dari tombol Connect (atau Settings → API Keys), lalu isi keduanya.

Kunci yang diawali `sb_secret_`, kunci `service_role`, dan kata sandi database tidak dipakai di proyek ini. Jangan dimasukkan ke berkas atau dikirim lewat chat.
