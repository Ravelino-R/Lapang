-- Hanya di Supabase. Jadwal dengan nama yang sama ditimpa, jadi aman dijalankan ulang.
-- Pemeriksaan manual, karena "if not exists" bisa gagal di Supabase bila pg_cron sudah aktif.
do $$
begin
  if not exists (select from pg_extension where extname = 'pg_cron') then
    create extension pg_cron;
  end if;
end
$$;
select cron.schedule('hapus-demo', '17 * * * *', 'select public.hapus_demo()');
