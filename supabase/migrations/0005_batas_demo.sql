-- Batas tambahan untuk demo. Aman dijalankan ulang; bila gagal di tengah, tidak ada yang berubah.
begin;

-- Tanpa batas ini, satu perintah bisa mengisi puluhan ribu tanggal dan menyiarkan semuanya. "restrictive" berarti
-- berlaku bersama milik_sendiri. Hanya untuk menambah: tanggal yang sudah lewat tetap bisa dihapus, dan mengubah tidak diizinkan.
-- hari_ini() tidak dipakai, karena pemilik tidak punya izin menjalankannya.
drop policy if exists batas_tanggal on public.libur;
create policy batas_tanggal on public.libur as restrictive for insert to authenticated
  with check (
    tanggal >= (now() at time zone 'Asia/Jakarta')::date
    and tanggal <= (now() at time zone 'Asia/Jakarta')::date + 366);

-- Sama dengan sebelumnya, ditambah GOR contoh milik akun email. "or replace" tidak mengubah izinnya: tetap hanya untuk cron.
create or replace function public.hapus_demo() returns int
language plpgsql set search_path = '' as $$
declare
  calon uuid[];
  jumlah int;
begin
  -- Kunci dulu, baru periksa GOR-nya di perintah terpisah: buat_demo mengunci pengguna yang sama,
  -- jadi GOR yang baru saja dibuat ulang pasti terlihat di sini.
  select array_agg(id) into calon from (
    select id from auth.users
    where is_anonymous and created_at < now() - interval '24 hours'
    for update skip locked
  ) u;
  delete from auth.users u
  where u.id = any (calon)
    and not exists (select from public.gor g where g.pemilik = u.id and (g.kedaluwarsa is null or g.kedaluwarsa > now()));
  get diagnostics jumlah = row_count;

  -- Akunnya dibiarkan. GOR tetap tidak punya kedaluwarsa, jadi tidak pernah ikut.
  delete from public.gor where id in (
    select id from public.gor where kedaluwarsa <= now() for update skip locked);
  return jumlah; -- pengguna yang dihapus
end
$$;

commit;
