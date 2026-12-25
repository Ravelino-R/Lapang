-- Hanya di Supabase. Jadwal dengan nama yang sama ditimpa, jadi aman dijalankan ulang.
create extension if not exists pg_cron;
select cron.schedule('hapus-demo', '17 * * * *', 'select public.hapus_demo()');
