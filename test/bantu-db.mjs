import { readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';
import { btree_gist } from '@electric-sql/pglite/contrib/btree_gist';

// Tiruan bagian Supabase yang dipakai migrasi, termasuk izin bawaannya yang longgar:
// tabel dan fungsi baru di public langsung terbuka untuk anon dan authenticated.
const TIRUAN = `
create schema extensions; create schema auth; create schema realtime;
create role anon; create role authenticated;
grant usage on schema public, auth to anon, authenticated;
alter default privileges in schema public grant all on tables to anon, authenticated;
alter default privileges in schema public grant execute on functions to anon, authenticated;
create table auth.users (
  id uuid primary key default gen_random_uuid(),
  email text,
  is_anonymous boolean not null default false,
  created_at timestamptz default now()
);
create function auth.uid() returns uuid language sql stable as
  $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
create table realtime.terkirim (payload jsonb not null, event text not null, topic text not null, private boolean not null);
create function realtime.send(payload jsonb, event text, topic text, private boolean default true) returns void language sql as
  $$ insert into realtime.terkirim values (payload, event, topic, private) $$;
`;

const migrasi = (nama) => readFile(new URL(`../supabase/migrations/${nama}`, import.meta.url), 'utf8');

/** `sql` mengembalikan baris-barisnya, `rpc` hasil satu fungsi public. */
const pemanggil = (/** @type {(teks: string, args?: unknown[]) => Promise<any[]>} */ sql) => ({
  sql,
  rpc: async (/** @type {string} */ nama, /** @type {Record<string, unknown>} */ args = {}) => {
    const isi = Object.keys(args).map((k, i) => `${k} => $${i + 1}`).join(', ');
    return (await sql(`select public.${nama}(${isi}) as hasil`, Object.values(args)))[0].hasil;
  },
});

/** @typedef {Awaited<ReturnType<typeof buatDb>>} Db */
export async function buatDb(berkas = ['0001_tabel.sql', '0002_fungsi.sql', '0004_bayar.sql', '0005_batas_demo.sql', '0006_bayar_dulu.sql']) {
  const pg = new PGlite({ extensions: { btree_gist } });
  await pg.exec(TIRUAN);
  const pasang = async (/** @type {string} */ nama) => void (await pg.exec(await migrasi(nama)));
  for (const nama of berkas) await pasang(nama);

  const admin = pemanggil(async (teks, args) => (await pg.query(teks, args)).rows);
  return {
    ...admin,
    pasang,
    /** Pemanggil dengan peran dan pengguna itu, satu transaksi tiap panggilan seperti PostgREST. */
    sebagai: (/** @type {'anon' | 'authenticated'} */ peran, /** @type {string} */ uid = '') =>
      pemanggil((teks, args) =>
        pg.transaction(async (tx) => {
          await tx.query(`select set_config('role', $1, true), set_config('request.jwt.claim.sub', $2, true)`, [peran, uid]);
          return (await tx.query(teks, args)).rows;
        })),
    /** @returns {Promise<string>} id pengguna anonim baru */
    penggunaBaru: async () => (await admin.sql('insert into auth.users (is_anonymous) values (true) returning id'))[0].id,
    tutup: () => pg.close(),
  };
}
