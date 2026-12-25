-- Di GOR contoh, pemesan harus membayar saat memesan. Aman dijalankan ulang; izin fungsinya tidak berubah.
-- Pesanan yang sudah ada dan pesanan telepon tidak berubah. GOR tetap masih dibayar di tempat, karena pembayarannya simulasi.
create or replace function public.pesan(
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
    -- Yang tidak dibayar melepas jamnya sendiri, jadi tidak ada jam yang tertahan oleh orang yang tidak datang.
    if g.kedaluwarsa is not null and p_metode is distinct from 'online' then
      raise exception 'METODE_TIDAK_SAH';
    end if;
    perform public.catat_pesanan(g, p_token, p_lapangan, p_tanggal, p_mulai, p_selesai, p_nama, p_wa, 'online', p_metode);
  elsif v_gor <> g.id then
    raise exception 'PESANAN_TIDAK_ADA';
  end if;
  return public.lihat_pesanan(p_token);
end
$$;
