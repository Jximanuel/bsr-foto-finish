-- Skema database Supabase untuk Web Bukti Foto Finish BSR 2026.
-- Jalankan sekali (aman dijalankan ulang). Semua tabel memakai RLS tanpa kebijakan,
-- jadi hanya server (kunci service role) yang bisa membaca/menulis.
-- Pengecualian: tabel `live` (sinyal realtime, tanpa data atlet) boleh dibaca publik.

-- Data utama: acara, seri, peserta, foto. Satu baris per dokumen.
create table if not exists kv (
  coll text not null,
  id   text not null,
  data jsonb not null default '{}'::jsonb,
  primary key (coll, id)
);
-- Nomor versi tiap jenis data: server memuat ulang hanya jika versinya berubah.
create table if not exists kv_ver (
  coll text primary key,
  v    bigint not null default 0
);
create table if not exists logs (
  id      bigserial primary key,
  heat_id text not null,
  actor   text not null,
  action  text not null,
  detail  text not null default '',
  at      timestamptz not null default now()
);
create index if not exists logs_heat_at on logs (heat_id, at desc);

create table if not exists live (
  id bigserial primary key,
  ev jsonb not null,
  at timestamptz not null default now()
);
create index if not exists live_at on live (at);

create table if not exists meta (
  id   text primary key,
  data jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);
create table if not exists locks (
  name    text primary key,
  next_at bigint not null default 0
);

alter table kv     enable row level security;
alter table kv_ver enable row level security;
alter table logs   enable row level security;
alter table live   enable row level security;
alter table meta   enable row level security;
alter table locks  enable row level security;

drop policy if exists live_read on live;
create policy live_read on live for select to anon, authenticated using (true);

-- Realtime untuk tabel live
do $$ begin
  alter publication supabase_realtime add table live;
exception when duplicate_object then null; when undefined_object then null;
end $$;

-- Terapkan banyak perubahan dalam satu transaksi + naikkan versi.
-- ops: [{coll,id,set,replace?}|{coll,id,del:true}]
create or replace function apply_ops(ops jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare op jsonb; colls text[] := '{}';
begin
  for op in select * from jsonb_array_elements(ops) loop
    if coalesce((op->>'del')::boolean, false) then
      delete from kv where coll = op->>'coll' and id = op->>'id';
    elsif coalesce((op->>'replace')::boolean, false) then
      insert into kv (coll, id, data) values (op->>'coll', op->>'id', op->'set')
      on conflict (coll, id) do update set data = excluded.data;
    else
      insert into kv (coll, id, data) values (op->>'coll', op->>'id', op->'set')
      on conflict (coll, id) do update set data = kv.data || excluded.data;
    end if;
    colls := array_append(colls, op->>'coll');
  end loop;
  insert into kv_ver (coll, v) select distinct c, 1 from unnest(colls) c
  on conflict (coll) do update set v = kv_ver.v + 1;
end $$;

-- Buat dokumen hanya jika belum ada. true = dibuat.
create or replace function kv_create(p_coll text, p_id text, p_data jsonb) returns boolean
language plpgsql security definer set search_path = public as $$
begin
  insert into kv (coll, id, data) values (p_coll, p_id, p_data) on conflict do nothing;
  if not found then return false; end if;
  insert into kv_ver (coll, v) values (p_coll, 1) on conflict (coll) do update set v = kv_ver.v + 1;
  return true;
end $$;

-- Versi semua jenis + isi jenis yang diminta, dalam satu snapshot.
create or replace function kv_load(p_colls text[]) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'ver',  coalesce((select jsonb_object_agg(coll, v) from kv_ver), '{}'::jsonb),
    'data', coalesce((select jsonb_object_agg(coll, m) from (
              select coll, jsonb_object_agg(id, data) m from kv where coll = any(p_colls) group by coll
            ) s), '{}'::jsonb)
  );
$$;

-- Kunci sederhana: true jika berhasil mengambil kunci untuk p_ms milidetik ke depan.
create or replace function take_lock(p_name text, p_ms bigint) returns boolean
language plpgsql security definer set search_path = public as $$
declare n bigint := (extract(epoch from clock_timestamp()) * 1000)::bigint;
begin
  insert into locks (name, next_at) values (p_name, 0) on conflict do nothing;
  update locks set next_at = n + p_ms where name = p_name and next_at <= n;
  return found;
end $$;

-- Batas tebak PIN per IP. true = masih boleh mencoba.
create or replace function login_gate(p_key text, p_failed boolean, p_window_ms bigint, p_max int) returns boolean
language plpgsql security definer set search_path = public as $$
declare n bigint := (extract(epoch from clock_timestamp()) * 1000)::bigint; cur jsonb; cnt int; since bigint;
begin
  select data into cur from meta where id = p_key for update;
  since := coalesce((cur->>'since')::bigint, 0);
  cnt := case when cur is null or n - since > p_window_ms then 0 else coalesce((cur->>'n')::int, 0) end;
  if p_failed then
    insert into meta (id, data) values (p_key, jsonb_build_object('n', cnt + 1, 'since', case when cnt = 0 then n else since end))
    on conflict (id) do update set data = excluded.data, updated_at = now();
  end if;
  return cnt < p_max;
end $$;

-- Kosongkan semua data (hanya untuk impor ulang).
create or replace function wipe_all() returns void
language plpgsql security definer set search_path = public as $$
begin
  truncate kv, kv_ver, logs, live, locks;
  delete from meta;
end $$;

revoke all on function apply_ops(jsonb), kv_create(text, text, jsonb), kv_load(text[]),
  take_lock(text, bigint), login_gate(text, boolean, bigint, int), wipe_all() from public, anon, authenticated;
grant execute on function apply_ops(jsonb), kv_create(text, text, jsonb), kv_load(text[]),
  take_lock(text, bigint), login_gate(text, boolean, bigint, int), wipe_all() to service_role;

-- Bucket foto (privat; dibuka lewat URL bertanda tangan dari server)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('photos', 'photos', false, 6291456, array['image/jpeg', 'image/png', 'image/webp', 'image/heic'])
on conflict (id) do nothing;
