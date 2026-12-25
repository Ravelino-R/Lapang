# Menyiapkan Supabase

Dikerjakan sekali oleh pemilik proyek. Nama menu bisa sedikit berbeda bila dashboard berubah.

1. **Buat akun dan proyek** di https://supabase.com/dashboard. Pilih paket Free dan region Asia-Pacific (server mana pun di wilayah itu cukup untuk demo). Simpan kata sandi database di pengelola kata sandi; situs ini tidak memerlukannya.
2. **Izinkan pengunjung tanpa akun:** Authentication → Sign In / Providers → nyalakan "Allow anonymous sign-ins", lalu simpan. Di halaman yang sama, bagian Email, biarkan "Confirm email" menyala. Situs ini tidak punya halaman daftar, tetapi siapa pun bisa mendaftar langsung lewat API Supabase; konfirmasi email mencegah akun dengan alamat yang bukan miliknya.
3. **Buat tabel dan aturannya:** buka SQL Editor. Tempel dan jalankan isi tiap berkas di `supabase/migrations/`, satu per satu dan berurutan:
   1. `0001_tabel.sql`
   2. `0002_fungsi.sql`
   3. `0003_hapus_terjadwal.sql`
   4. `0004_bayar.sql`
   5. `0005_batas_demo.sql`
   6. `0006_bayar_dulu.sql`

   Berhenti pada galat pertama dan catat pesannya. Berkas 1 dan 2 hanya untuk database kosong, jangan dijalankan dua kali. Bila proyeknya sudah berjalan dengan berkas 1 sampai 3, cukup jalankan berkas 4 lalu 5 (lihat di bawah). Bila berkas 4 juga sudah, cukup berkas 5 dan 6.
4. **Isi kunci publik:** salin `.env.example` menjadi `.env`. Ambil Project URL dan Publishable key dari tombol Connect (atau Settings → API Keys), lalu isi keduanya.

Kunci yang diawali `sb_secret_`, kunci `service_role`, dan kata sandi database tidak dipakai di proyek ini. Jangan dimasukkan ke berkas atau dikirim lewat chat.

## Menambah pembayaran simulasi ke proyek yang sudah berjalan

Jalankan `0004_bayar.sql` **sebelum** menerbitkan versi situs yang memakainya, karena halaman pemilik yang baru membaca kolom baru. Situs yang lama tetap berjalan setelahnya.

1. SQL Editor → tempel seluruh isi `supabase/migrations/0004_bayar.sql` → Run. Bila muncul peringatan tentang perintah yang menghapus, itu dua fungsi lama yang diganti versi barunya. Pesanan yang ada tidak dihapus dan dianggap "Bayar di tempat".
2. Bila ada galat, tidak ada yang berubah. Catat pesannya. Galat `column "metode" ... already exists` berarti berkas ini sudah pernah berhasil dijalankan.
3. Bila jadwal di situs galat tepat setelah itu, tunggu beberapa detik. Kalau masih galat, jalankan `notify pgrst, 'reload schema';`.
4. Periksa hasilnya di tab baru dengan perintah yang hanya membaca ini. Keempat kolomnya harus `true`:

```sql
select
  (select count(*) = 3 from information_schema.columns
    where table_schema = 'public' and table_name = 'pesanan'
      and column_name in ('metode', 'kode_bayar', 'batas_bayar')) as kolom_ada,
  (select count(*) = 1 from pg_proc
    where pronamespace = 'public'::regnamespace and proname = 'pesan') as pesan_satu_versi,
  has_function_privilege('anon', 'public.bayar_simulasi(uuid)', 'execute') as bayar_terbuka,
  not has_function_privilege('anon', 'public.lepas_habis(uuid)', 'execute') as fungsi_dalam_tertutup;
```

5. Di komputer, `npm run uji:rebutan` menguji rebutan jam dan pembayaran ke proyek itu. Semua barisnya harus `LULUS`.

## Menambah batas demo ke proyek yang sudah berjalan

`0005_batas_demo.sql` membatasi hari libur baru sampai 366 hari ke depan, dan menghapus GOR contoh yang kedaluwarsa juga bila pemiliknya akun email. GOR tetap dan pesanannya tidak berubah. Boleh dijalankan sebelum atau sesudah situs diterbitkan, dan aman diulang.

1. SQL Editor → tempel seluruh isi `supabase/migrations/0005_batas_demo.sql` → Run. Bila muncul peringatan tentang perintah yang menghapus, itu aturan lama yang diganti versi yang sama, dan fungsi pembersih GOR contoh.
2. Periksa hasilnya di tab baru. Kedua kolomnya harus `true`:

```sql
select
  exists (select from pg_policies
    where schemaname = 'public' and tablename = 'libur' and policyname = 'batas_tanggal') as batas_ada,
  pg_get_functiondef('public.hapus_demo()'::regprocedure) like '%delete from public.gor%' as pembersih_baru;
```

## Mewajibkan bayar saat memesan di proyek yang sudah berjalan

`0006_bayar_dulu.sql` membuat GOR contoh menolak pesanan "bayar di tempat" dari pemesan. Pesanan yang sudah ada dan pesanan telepon tidak berubah. Jalankan sesudah versi situs yang baru terbit, karena versi lama masih menawarkan bayar di tempat. Aman diulang.

1. SQL Editor → tempel seluruh isi `supabase/migrations/0006_bayar_dulu.sql` → Run.
2. Periksa hasilnya. Kolomnya harus `true`:

```sql
select prosrc like '%distinct from ''online''%' as bayar_dulu from pg_proc
where proname = 'pesan' and pronamespace = 'public'::regnamespace;
```
