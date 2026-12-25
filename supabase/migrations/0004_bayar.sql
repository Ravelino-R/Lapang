-- Pembayaran simulasi. Dijalankan sekali di atas 0001-0003; bila gagal di tengah, tidak ada yang berubah.
begin;

alter table public.pesanan
  add column metode text not null default 'tempat' check (metode in ('tempat', 'online')),
  add column kode_bayar uuid unique, -- satu-satunya kode di dalam QR; tidak membuka data pemesan
  -- Hanya terisi selama menunggu, dan tetap terisi bila pesanan batal karena waktunya habis.
  -- Lunas dan dibatalkan orang mengosongkannya.
  add column batas_bayar timestamptz,
  add constraint bayar_online_sah check ((metode = 'online') = (kode_bayar is not null)),
  add constraint batas_bayar_sah check (batas_bayar is null or (metode = 'online' and not lunas));
create index on public.pesanan (gor_id) where status = 'aktif' and batas_bayar is not null;

-- Bagian dalam.

-- Keadaan yang benar saat ini, juga bila barisnya belum sempat diubah menjadi 'batal'.
create function public.keadaan_bayar(p public.pesanan) returns text
language sql stable set search_path = '' as $$
  select case
    when p.batas_bayar is not null and (p.status = 'batal' or p.batas_bayar <= now()) then 'habis'
    when p.status = 'batal' then 'batal'
    when p.lunas then 'lunas'
    else 'menunggu'
  end
$$;

-- 0 berarti habis; null berarti tidak ada batas.
create function public.sisa_detik(p public.pesanan) returns int
language sql stable set search_path = '' as $$
  select case
    when p.batas_bayar is null then null
    when public.keadaan_bayar(p) = 'habis' then 0
    else ceil(extract(epoch from p.batas_bayar - now()))::int
  end
$$;

create or replace function public.bisa_batal(p public.pesanan) returns boolean
language sql stable set search_path = '' as $$
  select public.keadaan_bayar(p) = 'menunggu' and not public.sudah_lewat(p.tanggal, p.jam_mulai, now())
$$;

-- Dipanggil fungsi yang membaca, supaya tabel yang dibaca pemilik ikut benar dan perubahannya disiarkan sekali.
-- Baris yang sedang dikunci dilewati, jadi pembaca tidak pernah saling menunggu.
create function public.lepas_habis(p_gor uuid) returns void
language sql set search_path = '' as $$
  update public.pesanan set status = 'batal' where id in (
    select id from public.pesanan
    where gor_id = p_gor and status = 'aktif' and batas_bayar <= now()
    for update skip locked)
$$;

-- Sama dengan sebelumnya, ditambah metode dan pelepasan jam yang habis batas bayarnya.
drop function public.catat_pesanan(public.gor, uuid, uuid, date, int, int, text, text, text);
create function public.catat_pesanan(
  g public.gor, p_token uuid, p_lapangan uuid, p_tanggal date, p_mulai int, p_selesai int, p_nama text, p_wa text, p_asal text,
  p_metode text default 'tempat'
) returns void
language plpgsql set search_path = '' as $$
declare
  l public.lapangan;
  v_nama text := public.rapikan(p_nama);
  v_wa text := public.rapikan_wa(p_wa);
begin
  if (p_metode in ('tempat', 'online')) is not true then
    raise exception 'METODE_TIDAK_SAH';
  end if;
  if p_metode = 'online' and g.kedaluwarsa is null then
    raise exception 'BAYAR_ONLINE_TIDAK_ADA';
  end if;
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

  -- Berbeda dengan lepas_habis, di sini baris yang terkunci ditunggu: hasil pembayaran atau pembatalan
  -- yang sedang berjalan menentukan jamnya kosong atau tidak. Yang mengunci baris pesanan tidak pernah lalu menunggu GOR.
  update public.pesanan set status = 'batal' where gor_id = g.id and status = 'aktif' and batas_bayar <= now();

  insert into public.pesanan
    (token, gor_id, lapangan_id, tanggal, jam_mulai, jam_selesai, nama, wa, total, asal, metode, kode_bayar, batas_bayar)
  values (
    p_token, g.id, l.id, p_tanggal, p_mulai, p_selesai, v_nama, v_wa, public.hitung_harga(l, g, p_mulai, p_selesai), p_asal, p_metode,
    case when p_metode = 'online' then gen_random_uuid() end,
    case when p_metode = 'online' then now() + interval '15 minutes' end);
exception
  when exclusion_violation then raise exception 'JAM_TERISI';
  when unique_violation then raise exception 'PESANAN_TIDAK_ADA'; -- token baru saja dipakai di GOR lain
end
$$;

-- Untuk pemesan. Fungsi yang membaca sekarang bisa mengubah baris, jadi tidak lagi "stable".

create or replace function public.jadwal(p_kode text, p_tanggal date) returns json
language plpgsql security definer set search_path = '' as $$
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
  perform public.lepas_habis(g.id);

  return json_build_object(
    'nama', g.nama,
    'tanggal', p_tanggal,
    'libur', exists (select from public.libur where gor_id = g.id and tanggal = p_tanggal),
    'bayar_online', g.kedaluwarsa is not null,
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
                and (p.batas_bayar <= now()) is not true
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

create or replace function public.lihat_pesanan(p_token uuid) returns json
language plpgsql security definer set search_path = '' as $$
declare
  hasil json;
begin
  perform public.lepas_habis(gor_id) from public.pesanan where token = p_token;
  select json_build_object(
    'kode', p.kode, 'gor', g.nama, 'gor_kode', g.kode, 'lapangan', l.nama,
    'tanggal', p.tanggal, 'mulai', p.jam_mulai, 'selesai', p.jam_selesai,
    'nama', p.nama, 'total', p.total,
    'status', case when public.keadaan_bayar(p) in ('habis', 'batal') then 'batal' else 'aktif' end,
    'lunas', p.lunas, 'bisa_batal', public.bisa_batal(p),
    'metode', p.metode, 'kode_bayar', p.kode_bayar, 'sisa_detik', public.sisa_detik(p))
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

-- Yang lama dihapus: dengan dua versi, panggilan tanpa p_metode menjadi rancu.
drop function public.pesan(text, uuid, uuid, date, int, int, text, text);
create function public.pesan(
  p_kode text, p_token uuid, p_lapangan uuid, p_tanggal date, p_mulai int, p_selesai int, p_nama text, p_wa text,
  p_metode text default 'tempat'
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
    perform public.catat_pesanan(g, p_token, p_lapangan, p_tanggal, p_mulai, p_selesai, p_nama, p_wa, 'online', p_metode);
  elsif v_gor <> g.id then
    raise exception 'PESANAN_TIDAK_ADA';
  end if;
  return public.lihat_pesanan(p_token);
end
$$;

create or replace function public.batalkan_pesanan(p_token uuid) returns json
language plpgsql security definer set search_path = '' as $$
declare
  p public.pesanan;
begin
  select * into p from public.pesanan where token = p_token for update;
  if p.status = 'aktif' and public.keadaan_bayar(p) <> 'habis' then
    if not public.bisa_batal(p) then
      raise exception 'TIDAK_BISA_BATAL';
    end if;
    update public.pesanan set status = 'batal', batas_bayar = null where id = p.id;
  end if;
  return public.lihat_pesanan(p_token);
end
$$;

-- Untuk siapa pun yang memindai QR: tanpa nama, nomor, token, atau kode booking.
create function public.lihat_bayar(p_kode uuid) returns json
language plpgsql security definer set search_path = '' as $$
declare
  hasil json;
begin
  perform public.lepas_habis(gor_id) from public.pesanan where kode_bayar = p_kode;
  select json_build_object(
    'gor', g.nama, 'lapangan', l.nama, 'tanggal', p.tanggal, 'mulai', p.jam_mulai, 'selesai', p.jam_selesai,
    'total', p.total, 'keadaan', public.keadaan_bayar(p), 'sisa_detik', public.sisa_detik(p))
  into hasil
  from public.pesanan p
  join public.gor g on g.id = p.gor_id
  join public.lapangan l on l.id = p.lapangan_id
  where p.kode_bayar = p_kode;
  if not found then
    raise exception 'BAYAR_TIDAK_ADA';
  end if;
  return hasil;
end
$$;

-- Kunci barisnya menentukan urutan dengan pembayaran lain, pembatalan, dan pelepasan jam. GOR-nya dikunci dulu seperti di
-- pesan(): mengubah pesanan yang tetap aktif bisa memeriksa ulang tidak_dobel, lalu saling menunggu dengan pesanan baru.
create function public.bayar_simulasi(p_kode uuid) returns json
language plpgsql security definer set search_path = '' as $$
declare
  g public.gor;
  p public.pesanan;
begin
  select * into g from public.gor where id = (select gor_id from public.pesanan where kode_bayar = p_kode) for update;
  select * into p from public.pesanan where kode_bayar = p_kode for update;
  if not found then
    raise exception 'BAYAR_TIDAK_ADA';
  end if;
  case public.keadaan_bayar(p)
    when 'habis' then raise exception 'BAYAR_HABIS';
    when 'batal' then raise exception 'BAYAR_BATAL';
    when 'lunas' then null;
    else
      if g.kedaluwarsa is null then -- GOR contoh yang dijadikan tetap
        raise exception 'BAYAR_ONLINE_TIDAK_ADA';
      elsif g.kedaluwarsa <= now() then
        raise exception 'GOR_TIDAK_ADA';
      end if;
      update public.pesanan set lunas = true, batas_bayar = null where id = p.id;
  end case;
  return public.lihat_bayar(p_kode);
end
$$;

-- Untuk pemilik.

create or replace function public.ubah_pesanan(p_id uuid, p_aksi text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  g public.gor;
  p public.pesanan;
begin
  if (p_aksi in ('batal', 'lunas', 'belum_lunas')) is not true then
    raise exception 'AKSI_TIDAK_SAH';
  end if;
  select * into g from public.gor
  where pemilik = auth.uid() and id = (select gor_id from public.pesanan where id = p_id)
  for update; -- alasannya sama dengan bayar_simulasi
  if not found then
    raise exception 'BUKAN_PEMILIK';
  end if;
  if g.kedaluwarsa <= now() then
    raise exception 'GOR_TIDAK_ADA';
  end if;

  select * into p from public.pesanan where id = p_id for update;
  if p_aksi <> 'batal' then
    case public.keadaan_bayar(p)
      when 'habis' then raise exception 'BAYAR_HABIS';
      when 'batal' then raise exception 'SUDAH_BATAL';
      else null;
    end case;
  end if;

  if p_aksi = 'batal' then
    -- Yang sudah habis tetap tercatat habis, bukan dibatalkan orang.
    update public.pesanan set status = 'batal', batas_bayar = case when public.keadaan_bayar(p) = 'habis' then batas_bayar end
    where id = p_id;
  elsif p_aksi = 'lunas' then
    if p.metode = 'online' and not p.lunas then
      -- Pemilik menerima uangnya langsung, jadi pesanan ini menjadi "bayar di tempat" dan batasnya gugur.
      update public.pesanan set lunas = true, metode = 'tempat', kode_bayar = null, batas_bayar = null where id = p_id;
    else
      update public.pesanan set lunas = true where id = p_id;
    end if;
  else
    if p.metode = 'online' and p.lunas then
      raise exception 'AKSI_TIDAK_SAH';
    end if;
    update public.pesanan set lunas = false where id = p_id;
  end if;
end
$$;

create or replace function public.ringkasan(p_senin date) returns json
language plpgsql security definer set search_path = '' as $$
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
  perform public.lepas_habis(g.id);

  return (
    with minggu as (
      select * from public.pesanan
      where gor_id = g.id and status = 'aktif' and (batas_bayar <= now()) is not true
        and tanggal between p_senin and p_senin + 6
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

-- Supabase membuka fungsi baru untuk semua peran; tutup yang baru, lalu buka seperlunya. Izin fungsi lama tidak berubah.
revoke execute on function
  public.keadaan_bayar, public.sisa_detik, public.lepas_habis, public.catat_pesanan,
  public.pesan, public.lihat_bayar, public.bayar_simulasi
from public, anon, authenticated;
grant execute on function public.pesan, public.lihat_bayar, public.bayar_simulasi to anon, authenticated;

-- jadwal, lihat_pesanan, dan ringkasan gagal (25006) selama API masih mengira fungsi itu hanya membaca.
notify pgrst, 'reload schema';

commit;
