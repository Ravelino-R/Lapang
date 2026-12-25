create extension if not exists btree_gist with schema extensions;

-- Kode acak diambil dari digit heksa uuid, diganti huruf mati supaya tidak membentuk kata.
create table public.gor (
  id uuid primary key default gen_random_uuid(),
  kode text not null unique
    default translate(left(replace(gen_random_uuid()::text, '-', ''), 10), '0123456789abcdef', 'bcdfghjkmnpqrstv'),
  pemilik uuid not null unique references auth.users on delete cascade,
  nama text not null check (char_length(btrim(nama)) between 1 and 60),
  jam_buka int not null,
  jam_tutup int not null,
  ramai_mulai int not null,
  ramai_selesai int not null,
  kedaluwarsa timestamptz, -- null = GOR tetap
  constraint jam_buka_sah check (0 <= jam_buka and jam_buka < jam_tutup and jam_tutup <= 24),
  constraint jam_ramai_sah check (0 <= ramai_mulai and ramai_mulai <= ramai_selesai and ramai_selesai <= 24)
);

create table public.lapangan (
  id uuid primary key default gen_random_uuid(),
  gor_id uuid not null references public.gor on delete cascade,
  nama text not null check (char_length(btrim(nama)) between 1 and 60),
  urutan int not null,
  harga_biasa int not null check (harga_biasa >= 0),
  harga_ramai int not null check (harga_ramai >= 0),
  aktif boolean not null default true
);
create index on public.lapangan (gor_id);

create table public.libur (
  gor_id uuid not null references public.gor on delete cascade,
  tanggal date not null,
  primary key (gor_id, tanggal)
);

create table public.pesanan (
  id uuid primary key default gen_random_uuid(),
  token uuid not null unique default gen_random_uuid(),
  kode text not null
    default translate(left(replace(gen_random_uuid()::text, '-', ''), 6), '0123456789abcdef', 'BCDFGHJKMNPQRSTV'),
  gor_id uuid not null references public.gor on delete cascade,
  lapangan_id uuid not null references public.lapangan on delete cascade,
  tanggal date not null,
  jam_mulai int not null,
  jam_selesai int not null, -- tidak ikut dipakai
  nama text not null,
  wa text,
  total bigint not null check (total >= 0),
  asal text not null check (asal in ('online', 'telepon')),
  status text not null default 'aktif' check (status in ('aktif', 'batal')),
  lunas boolean not null default false,
  dibuat timestamptz not null default now(),
  constraint jam_sah check (0 <= jam_mulai and jam_mulai < jam_selesai and jam_selesai <= 24),
  constraint tidak_dobel exclude using gist
    (lapangan_id with =, tanggal with =, int4range(jam_mulai, jam_selesai) with &&)
    where (status = 'aktif')
);
create index on public.pesanan (gor_id, tanggal);

alter table public.gor enable row level security;
alter table public.lapangan enable row level security;
alter table public.libur enable row level security;
alter table public.pesanan enable row level security;

-- Supabase membuka tabel baru untuk anon dan authenticated; tutup dulu, lalu buka seperlunya.
revoke all on public.gor, public.lapangan, public.libur, public.pesanan from public, anon, authenticated;
grant select on public.gor, public.lapangan, public.libur, public.pesanan to authenticated;
grant update (nama, jam_buka, jam_tutup, ramai_mulai, ramai_selesai) on public.gor to authenticated;
grant update (nama, harga_biasa, harga_ramai, aktif) on public.lapangan to authenticated;
grant insert, delete on public.libur to authenticated;

-- Tanpa "with check", syarat "using" juga berlaku untuk baris barunya.
create policy milik_sendiri on public.gor for all to authenticated
  using (pemilik = (select auth.uid()));
create policy milik_sendiri on public.lapangan for all to authenticated
  using (gor_id in (select id from public.gor where pemilik = (select auth.uid())));
create policy milik_sendiri on public.libur for all to authenticated
  using (gor_id in (select id from public.gor where pemilik = (select auth.uid())));
create policy milik_sendiri on public.pesanan for all to authenticated
  using (gor_id in (select id from public.gor where pemilik = (select auth.uid())));
