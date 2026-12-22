-- ==========================================================================
-- 26_frame — Skema Database Supabase, RLS, Hash PIN & Row Locking
-- ==========================================================================

create extension if not exists pgcrypto;

-- 1. Daftar Admin tunggal
create table if not exists public.admins (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);

-- 2. Klien
create table if not exists public.clients (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  whatsapp text not null,
  package_tier text not null default 'basic' check (package_tier in ('basic', 'premium')),
  photo_limit integer not null default 20 check (photo_limit > 0),
  price integer not null default 250000,
  status text not null default 'booking',
  location text,
  drive_url text,
  notes text,
  created_at timestamptz not null default now()
);

-- 3. Galeri (PIN disimpan sebagai hash bcrypt via pgcrypto)
create table if not exists public.galleries (
  id uuid primary key default gen_random_uuid(),
  client_id uuid references public.clients(id) on delete set null,
  title text not null,
  code text not null unique,
  pin_hash text not null,
  photo_limit integer not null default 20 check (photo_limit > 0),
  locked boolean not null default false,
  failed_attempts integer not null default 0,
  locked_until timestamptz,
  created_at timestamptz not null default now()
);

-- 4. Foto
create table if not exists public.photos (
  id uuid primary key default gen_random_uuid(),
  gallery_id uuid not null references public.galleries(id) on delete cascade,
  original_name text not null,
  preview_path text not null,
  thumb_path text not null,
  width integer,
  height integer,
  created_at timestamptz not null default now()
);

-- 5. Pilihan Foto Klien
create table if not exists public.selections (
  gallery_id uuid not null references public.galleries(id) on delete cascade,
  photo_id uuid not null references public.photos(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (gallery_id, photo_id)
);

-- 6. Jadwal Sesi
create table if not exists public.sessions (
  id uuid primary key default gen_random_uuid(),
  client_id uuid references public.clients(id) on delete set null,
  title text not null,
  location text,
  notes text,
  start_at timestamptz not null,
  end_at timestamptz not null,
  created_at timestamptz not null default now(),
  check (end_at > start_at)
);

-- Helper: cek apakah caller adalah admin
create or replace function public.is_admin()
returns boolean language sql security definer stable as $$
  select exists (select 1 from public.admins where user_id = auth.uid());
$$;

-- Aktifkan Row Level Security di SEMUA tabel
alter table public.admins enable row level security;
alter table public.clients enable row level security;
alter table public.galleries enable row level security;
alter table public.photos enable row level security;
alter table public.selections enable row level security;
alter table public.sessions enable row level security;

create policy "admin_all_admins" on public.admins for all using (public.is_admin()) with check (public.is_admin());
create policy "admin_all_clients" on public.clients for all using (public.is_admin()) with check (public.is_admin());
create policy "admin_all_galleries" on public.galleries for all using (public.is_admin()) with check (public.is_admin());
create policy "admin_all_photos" on public.photos for all using (public.is_admin()) with check (public.is_admin());
create policy "admin_all_selections" on public.selections for all using (public.is_admin()) with check (public.is_admin());
create policy "admin_all_sessions" on public.sessions for all using (public.is_admin()) with check (public.is_admin());

-- Fungsi database: buat_galeri -> kode acak + PIN di-hash
create or replace function public.buat_galeri(
  p_client_id uuid,
  p_title text,
  p_pin text,
  p_photo_limit integer default 20
)
returns text language plpgsql security definer as $$
declare
  v_code text;
begin
  if not public.is_admin() then
    raise exception 'Akses ditolak';
  end if;
  v_code := upper(substr(encode(gen_random_bytes(4), 'hex'), 1, 6));
  insert into public.galleries (client_id, title, code, pin_hash, photo_limit)
  values (p_client_id, p_title, v_code, crypt(p_pin, gen_salt('bf')), p_photo_limit);
  return v_code;
end;
$$;

-- Fungsi database: simpan_pilihan (mengunci baris galeri FOR UPDATE agar batas tak tembus dari 2 perangkat)
-- Dipanggil oleh Edge Function (service_role)
create or replace function public.simpan_pilihan(
  p_gallery_id uuid,
  p_photo_ids uuid[]
)
returns integer language plpgsql security definer as $$
declare
  v_gal public.galleries%rowtype;
  v_unique_ids uuid[];
  v_valid_count integer;
begin
  select * into v_gal from public.galleries where id = p_gallery_id for update;
  if not found then
    raise exception 'Galeri tidak ditemukan' using errcode = 'P0002';
  end if;
  if v_gal.locked then
    raise exception 'Galeri sudah dikunci' using errcode = 'P0009';
  end if;

  select coalesce(array_agg(distinct x), '{}') into v_unique_ids from unnest(p_photo_ids) as x;

  if array_length(v_unique_ids, 1) > v_gal.photo_limit then
    raise exception 'Melebihi batas pilihan paket (% foto)', v_gal.photo_limit using errcode = 'P0009';
  end if;

  -- Pastikan semua foto milik galeri ini
  select count(*) into v_valid_count
  from public.photos
  where gallery_id = p_gallery_id and id = any(v_unique_ids);

  if coalesce(array_length(v_unique_ids, 1), 0) <> v_valid_count then
    raise exception 'Terdapat foto yang bukan milik galeri ini' using errcode = 'P0001';
  end if;

  delete from public.selections where gallery_id = p_gallery_id;
  insert into public.selections (gallery_id, photo_id)
  select p_gallery_id, unnest(v_unique_ids);

  return v_valid_count;
end;
$$;

-- Storage bucket privat
insert into storage.buckets (id, name, public)
values ('galeri-privat', 'galeri-privat', false)
on conflict (id) do nothing;

create policy "admin_storage_all" on storage.objects
for all using (bucket_id = 'galeri-privat' and public.is_admin())
with check (bucket_id = 'galeri-privat' and public.is_admin());

-- Fungsi database: verify_gallery_pin (dipanggil Edge Function dengan service role)
create or replace function public.verify_gallery_pin(
  p_gallery_id uuid,
  p_pin text
)
returns boolean language plpgsql security definer as $$
declare
  v_hash text;
begin
  select pin_hash into v_hash from public.galleries where id = p_gallery_id;
  if v_hash is null then
    return false;
  end if;
  return crypt(p_pin, v_hash) = v_hash;
end;
$$;

revoke all on function public.verify_gallery_pin(uuid, text) from public, anon, authenticated;
grant execute on function public.verify_gallery_pin(uuid, text) to service_role;
revoke all on function public.simpan_pilihan(uuid, uuid[]) from public, anon, authenticated;
grant execute on function public.simpan_pilihan(uuid, uuid[]) to service_role;
