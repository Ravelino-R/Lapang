-- Bagian dalam: tidak bisa dipanggil dari luar (lihat izin di akhir file).

create function public.hari_ini() returns date
language sql stable set search_path = '' as $$
  select (now() at time zone 'Asia/Jakarta')::date
$$;

create function public.sudah_lewat(tanggal date, jam int, sekarang timestamptz) returns boolean
language sql immutable set search_path = '' as $$
  select (tanggal + jam * interval '1 hour') at time zone 'Asia/Jakarta' <= sekarang
$$;

-- Spasi yang sama dengan \s di JavaScript, supaya hasilnya cocok dengan src/lib/teks.mjs.
create function public.rapikan(p_teks text) returns text
language sql immutable set search_path = '' as $$
  select btrim(regexp_replace(p_teks, '[\s\u00a0\u1680\u2000-\u200a\u2028\u2029\u202f\u205f\u3000\ufeff]+', ' ', 'g'))
$$;

create function public.rapikan_wa(p_teks text) returns text
language sql immutable set search_path = '' as $$
  select substring(
    regexp_replace(regexp_replace(regexp_replace(public.rapikan(p_teks), '[ ().-]', '', 'g'), '^\+', ''), '^0', '62')
    from '^628[0-9]{7,11}$')
$$;

create function public.hitung_harga(l public.lapangan, g public.gor, p_mulai int, p_selesai int) returns bigint
language sql immutable set search_path = '' as $$
  select sum(case when jam >= g.ramai_mulai and jam < g.ramai_selesai then l.harga_ramai else l.harga_biasa end)
  from generate_series(p_mulai, p_selesai - 1) jam
$$;

create function public.bisa_batal(p public.pesanan) returns boolean
language sql stable set search_path = '' as $$
  select p.status = 'aktif' and not p.lunas and not public.sudah_lewat(p.tanggal, p.jam_mulai, now())
$$;

-- Semua aturan pemesanan. Pemanggil sudah mengunci baris GOR-nya dengan "for update", jadi batas 200,
-- hari libur, dan pengaturan GOR tidak bisa berubah di tengah jalan.
create function public.catat_pesanan(
  g public.gor, p_token uuid, p_lapangan uuid, p_tanggal date, p_mulai int, p_selesai int, p_nama text, p_wa text, p_asal text
) returns void
language plpgsql set search_path = '' as $$
declare
  l public.lapangan;
  v_nama text := public.rapikan(p_nama);
  v_wa text := public.rapikan_wa(p_wa);
begin
  if (p_tanggal between public.hari_ini() and public.hari_ini() + 13) is not true then
    raise exception 'TANGGAL_TIDAK_SAH';
  end if;
  if exists (select from public.libur where gor_id = g.id and tanggal = p_tanggal) then
    raise exception 'LIBUR';
  end if;

  if (p_mulai >= g.jam_buka and p_selesai <= g.jam_tutup and p_selesai::bigint - p_mulai between 1 and 4) is not true then
    raise exception 'JAM_TIDAK_SAH';
  end if;
  -- "for share" menahan perubahan harga sampai total tercatat.
  select * into l from public.lapangan where id = p_lapangan and gor_id = g.id and aktif for share;
  if not found then
    raise exception 'JAM_TIDAK_SAH';
  end if;
  if public.sudah_lewat(p_tanggal, p_mulai, now()) then
    raise exception 'JAM_LEWAT';
  end if;

  if (char_length(v_nama) between 2 and 60) is not true then
    raise exception 'NAMA_TIDAK_SAH';
  end if;
  if v_wa is null and (p_asal = 'online' or public.rapikan(p_wa) <> '') then
    raise exception 'WA_TIDAK_SAH';
  end if;

  if g.kedaluwarsa is not null and (select count(*) from public.pesanan where gor_id = g.id) >= 200 then
    raise exception 'PENUH';
  end if;

  insert into public.pesanan (token, gor_id, lapangan_id, tanggal, jam_mulai, jam_selesai, nama, wa, total, asal)
  values (p_token, g.id, l.id, p_tanggal, p_mulai, p_selesai, v_nama, v_wa, public.hitung_harga(l, g, p_mulai, p_selesai), p_asal);
exception
  when exclusion_violation then raise exception 'JAM_TERISI';
  when unique_violation then raise exception 'PESANAN_TIDAK_ADA'; -- token baru saja dipakai di GOR lain
end
$$;

-- Memberi tahu halaman yang terbuka tanggal mana yang berubah, tanpa data pribadi.
create function public.siarkan() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  baris jsonb := to_jsonb(coalesce(new, old));
  v_kode text;
begin
  select kode into v_kode from public.gor where id = coalesce(baris ->> 'gor_id', baris ->> 'id')::uuid;
  if found then -- GOR sudah tidak ada saat penghapusan beruntun
    perform realtime.send(
      case when baris ? 'tanggal' then jsonb_build_object('tanggal', baris -> 'tanggal') else '{}'::jsonb end,
      'berubah', 'gor:' || v_kode, false);
  end if;
  return null;
end
$$;

create trigger siarkan after insert or update or delete on public.pesanan for each row execute function public.siarkan();
create trigger siarkan after insert or update or delete on public.libur for each row execute function public.siarkan();
create trigger siarkan after insert or update or delete on public.lapangan for each row execute function public.siarkan();
create trigger siarkan after update on public.gor for each row execute function public.siarkan();

-- Untuk pemesan.

create function public.jadwal(p_kode text, p_tanggal date) returns json
language plpgsql stable security definer set search_path = '' as $$
declare
  g public.gor;
begin
  select * into g from public.gor where kode = p_kode;
  if not found or g.kedaluwarsa <= now() then
    raise exception 'GOR_TIDAK_ADA';
  end if;
  if (p_tanggal between public.hari_ini() and public.hari_ini() + 13) is not true then
    raise exception 'TANGGAL_TIDAK_SAH';
  end if;

  return json_build_object(
    'nama', g.nama,
    'tanggal', p_tanggal,
    'libur', exists (select from public.libur where gor_id = g.id and tanggal = p_tanggal),
    'jam_buka', g.jam_buka,
    'jam_tutup', g.jam_tutup,
    'lapangan', (
      select coalesce(json_agg(json_build_object('id', l.id, 'nama', l.nama, 'jam', (
        select json_agg(json_build_object(
          'jam', jam,
          'harga', public.hitung_harga(l, g, jam, jam + 1),
          'keadaan', case
            when public.sudah_lewat(p_tanggal, jam, now()) then 'lewat'
            when exists (
              select from public.pesanan p
              where p.lapangan_id = l.id and p.tanggal = p_tanggal and p.status = 'aktif'
                and jam >= p.jam_mulai and jam < p.jam_selesai
            ) then 'terisi'
            else 'kosong'
          end) order by jam)
        from generate_series(g.jam_buka, g.jam_tutup - 1) jam
      )) order by l.urutan, l.nama), '[]')
      from public.lapangan l
      where l.gor_id = g.id and l.aktif
    ));
end
$$;

create function public.lihat_pesanan(p_token uuid) returns json
language plpgsql stable security definer set search_path = '' as $$
declare
  hasil json;
begin
  select json_build_object(
    'kode', p.kode, 'gor', g.nama, 'gor_kode', g.kode, 'lapangan', l.nama,
    'tanggal', p.tanggal, 'mulai', p.jam_mulai, 'selesai', p.jam_selesai,
    'nama', p.nama, 'total', p.total, 'status', p.status, 'lunas', p.lunas, 'bisa_batal', public.bisa_batal(p))
  into hasil
  from public.pesanan p
  join public.gor g on g.id = p.gor_id
  join public.lapangan l on l.id = p.lapangan_id
  where p.token = p_token;
  if not found then
    raise exception 'PESANAN_TIDAK_ADA';
  end if;
  return hasil;
end
$$;

create function public.pesan(
  p_kode text, p_token uuid, p_lapangan uuid, p_tanggal date, p_mulai int, p_selesai int, p_nama text, p_wa text
) returns json
language plpgsql security definer set search_path = '' as $$
declare
  g public.gor;
  v_gor uuid;
begin
  select * into g from public.gor where kode = p_kode for update;
  if not found or g.kedaluwarsa <= now() then
    raise exception 'GOR_TIDAK_ADA';
  end if;
  if p_token is null then
    raise exception 'PESANAN_TIDAK_ADA';
  end if;

  select gor_id into v_gor from public.pesanan where token = p_token;
  if not found then
    perform public.catat_pesanan(g, p_token, p_lapangan, p_tanggal, p_mulai, p_selesai, p_nama, p_wa, 'online');
  elsif v_gor <> g.id then
    raise exception 'PESANAN_TIDAK_ADA';
  end if;
  return public.lihat_pesanan(p_token);
end
$$;

create function public.batalkan_pesanan(p_token uuid) returns json
language plpgsql security definer set search_path = '' as $$
declare
  p public.pesanan;
begin
  select * into p from public.pesanan where token = p_token for update;
  if p.status = 'aktif' then
    if not public.bisa_batal(p) then
      raise exception 'TIDAK_BISA_BATAL';
    end if;
    update public.pesanan set status = 'batal' where id = p.id;
  end if;
  return public.lihat_pesanan(p_token);
end
$$;

-- Untuk pemilik.

create function public.buat_demo() returns text
language plpgsql security definer set search_path = '' as $$
declare
  g public.gor;
begin
  -- Mengunci penggunanya, supaya dua panggilan bersamaan tidak membuat dua GOR.
  perform from auth.users where id = auth.uid() for update;
  if not found then
    raise exception 'BUKAN_PEMILIK';
  end if;

  delete from public.gor where pemilik = auth.uid() and kedaluwarsa <= now();
  select * into g from public.gor where pemilik = auth.uid();
  if found then
    return g.kode;
  end if;

  insert into public.gor (pemilik, nama, jam_buka, jam_tutup, ramai_mulai, ramai_selesai, kedaluwarsa)
  values (auth.uid(), 'GOR Contoh', 8, 23, 20, 23, now() + interval '24 hours')
  returning * into g;

  insert into public.lapangan (gor_id, nama, urutan, harga_biasa, harga_ramai)
  select g.id, 'Lap ' || n, n, 80000, 100000 from generate_series(1, 3) n;

  insert into public.pesanan (gor_id, lapangan_id, tanggal, jam_mulai, jam_selesai, nama, wa, total, asal, lunas)
  select g.id, l.id, date_trunc('week', public.hari_ini())::date + c.hari, c.mulai, c.selesai, c.nama, c.wa,
    public.hitung_harga(l, g, c.mulai, c.selesai), c.asal, c.lunas
  from (values
    (0, 1, 19, 21, 'Bagas Pratama', '628000000001', 'online', true),
    (0, 2, 9, 10, 'Ibu Ratna', '628000000002', 'telepon', true),
    (1, 3, 20, 22, 'Dimas Saputra', '628000000003', 'online', true),
    (2, 1, 18, 20, 'Klub Smes Santai', '628000000004', 'telepon', true),
    (2, 2, 19, 21, 'Nadia Putri', '628000000005', 'online', false),
    (3, 2, 20, 23, 'Rizky Maulana', '628000000006', 'online', true),
    (4, 1, 16, 18, 'Tim Kantor Melati', '628000000007', 'telepon', false),
    (4, 3, 19, 21, 'Yoga Firmansyah', '628000000008', 'online', true),
    (5, 1, 8, 11, 'Arisan Keluarga Hadi', '628000000009', 'telepon', true),
    (5, 2, 19, 22, 'Fajar Nugroho', '628000000010', 'online', false),
    (6, 1, 9, 11, 'Intan Lestari', '628000000011', 'online', true),
    (6, 3, 17, 19, 'Hendra Wijaya', '628000000012', 'online', false)
  ) c (hari, lapangan, mulai, selesai, nama, wa, asal, lunas)
  join public.lapangan l on l.gor_id = g.id and l.urutan = c.lapangan;

  return g.kode;
end
$$;

create function public.pesan_telepon(
  p_lapangan uuid, p_tanggal date, p_mulai int, p_selesai int, p_nama text, p_wa text
) returns json
language plpgsql security definer set search_path = '' as $$
declare
  g public.gor;
  v_token uuid := gen_random_uuid();
begin
  select * into g from public.gor
  where pemilik = auth.uid() and id = (select gor_id from public.lapangan where id = p_lapangan)
  for update;
  if not found then
    raise exception 'BUKAN_PEMILIK';
  end if;
  if g.kedaluwarsa <= now() then
    raise exception 'GOR_TIDAK_ADA';
  end if;
  perform public.catat_pesanan(g, v_token, p_lapangan, p_tanggal, p_mulai, p_selesai, p_nama, p_wa, 'telepon');
  return public.lihat_pesanan(v_token);
end
$$;

create function public.ubah_pesanan(p_id uuid, p_aksi text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  g public.gor;
begin
  if (p_aksi in ('batal', 'lunas', 'belum_lunas')) is not true then
    raise exception 'AKSI_TIDAK_SAH';
  end if;
  select * into g from public.gor
  where pemilik = auth.uid() and id = (select gor_id from public.pesanan where id = p_id);
  if not found then
    raise exception 'BUKAN_PEMILIK';
  end if;
  if g.kedaluwarsa <= now() then
    raise exception 'GOR_TIDAK_ADA';
  end if;
  update public.pesanan set
    status = case when p_aksi = 'batal' then 'batal' else status end,
    lunas = case p_aksi when 'lunas' then true when 'belum_lunas' then false else lunas end
  where id = p_id;
end
$$;

create function public.ringkasan(p_senin date) returns json
language plpgsql stable security definer set search_path = '' as $$
declare
  g public.gor;
begin
  select * into g from public.gor where pemilik = auth.uid();
  if not found then
    raise exception 'BUKAN_PEMILIK';
  end if;
  if g.kedaluwarsa <= now() then
    raise exception 'GOR_TIDAK_ADA';
  end if;
  if extract(isodow from p_senin) is distinct from 1 then
    raise exception 'TANGGAL_TIDAK_SAH';
  end if;

  return (
    with minggu as (
      select * from public.pesanan
      where gor_id = g.id and status = 'aktif' and tanggal between p_senin and p_senin + 6
    )
    select json_build_object(
      'pendapatan', (select coalesce(sum(total) filter (where lunas), 0) from minggu),
      'jumlah', (select count(*) from minggu),
      'per_jam', (
        select json_agg(json_build_object(
          'jam', jam, 'terpesan', (select count(*) from minggu where jam >= jam_mulai and jam < jam_selesai)) order by jam)
        -- Pesanan lama bisa berada di luar jam buka yang baru.
        from generate_series(
          least(g.jam_buka, (select min(jam_mulai) from minggu)),
          greatest(g.jam_tutup, (select max(jam_selesai) from minggu)) - 1) jam))
  );
end
$$;

-- Hanya untuk cron. Pengguna yang GOR-nya masih berlaku dibiarkan sampai GOR itu habis.
create function public.hapus_demo() returns int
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
  return jumlah;
end
$$;

-- Supabase membuka fungsi baru untuk semua peran; tutup semuanya, lalu buka seperlunya.
revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on function public.jadwal, public.pesan, public.lihat_pesanan, public.batalkan_pesanan to anon, authenticated;
grant execute on function public.buat_demo, public.pesan_telepon, public.ubah_pesanan, public.ringkasan to authenticated;
