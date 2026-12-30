-- =============================================================================
-- Vizinhô · Migration 001: Extensions, Enums, Core Schema & Spatial Indexes
-- Target: Supabase (PostgreSQL + PostGIS)
-- =============================================================================

-- Extensions (installed in the standard Supabase `extensions` schema)
create schema if not exists extensions;
create extension if not exists pgcrypto with schema extensions;
create extension if not exists postgis with schema extensions;

-- -----------------------------------------------------------------------------
-- 1. Domain Enums (matching src/types/vizinho.ts)
-- -----------------------------------------------------------------------------
do $$
begin
  if not exists (select 1 from pg_type where typname = 'alert_category') then
    create type public.alert_category as enum (
      'seguranca',
      'pets',
      'obras',
      'clima',
      'servicos'
    );
  end if;

  if not exists (select 1 from pg_type where typname = 'alert_status') then
    create type public.alert_status as enum (
      'ativo',
      'verificacao',
      'resolvido',
      'falso_alarme'
    );
  end if;

  if not exists (select 1 from pg_type where typname = 'service_type') then
    create type public.service_type as enum (
      'agua',
      'luz',
      'internet'
    );
  end if;

  if not exists (select 1 from pg_type where typname = 'pet_species') then
    create type public.pet_species as enum (
      'cao',
      'gato',
      'outros'
    );
  end if;

  if not exists (select 1 from pg_type where typname = 'pet_status') then
    create type public.pet_status as enum (
      'perdido',
      'encontrado',
      'avistamento'
    );
  end if;

  if not exists (select 1 from pg_type where typname = 'vote_type') then
    create type public.vote_type as enum (
      'confirm',
      'active',
      'resolved',
      'false'
    );
  end if;
end $$;

-- -----------------------------------------------------------------------------
-- 2. Utility Functions & Triggers
-- -----------------------------------------------------------------------------

-- Strips non-digits and optional leading Brazilian country code (55)
create or replace function public.normalize_phone_br(raw text)
returns text
language sql
immutable
set search_path = ''
as $$
  select case
    when length(d.digits) > 11 and left(d.digits, 2) = '55' then substr(d.digits, 3)
    else d.digits
  end
  from (
    select regexp_replace(coalesce(raw, ''), '\D', '', 'g') as digits
  ) d;
$$;

create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create or replace function public.sync_location_geog()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.lat is not null and new.lng is not null then
    if new.lat < -90 or new.lat > 90 or new.lng < -180 or new.lng > 180 then
      raise exception 'Coordenadas inválidas: lat=%, lng=%', new.lat, new.lng;
    end if;
    new.location_geog := extensions.ST_SetSRID(
      extensions.ST_MakePoint(new.lng, new.lat),
      4326
    )::extensions.geography;
  else
    new.location_geog := null;
  end if;
  return new;
end;
$$;

-- Verified ADM check: strictly phone 41987793974 confirmed in auth.users
-- (never relies on an unverified client-editable column).
create or replace function public.is_admin_user()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from auth.users u
    where u.id = auth.uid()
      and (
        public.normalize_phone_br(u.phone) = '41987793974'
        or coalesce(u.raw_app_meta_data ->> 'role', '') = 'admin'
      )
  );
$$;

revoke all on function public.is_admin_user() from public;
grant execute on function public.is_admin_user() to authenticated;

-- -----------------------------------------------------------------------------
-- 3. Profiles Table (starts blank until user completes name + phone)
-- -----------------------------------------------------------------------------
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  name text not null default '',
  phone text not null default '',
  phone_digits text generated always as (public.normalize_phone_br(phone)) stored,
  email text,
  initials text not null default '?',
  neighborhood text not null default '',
  base_street text not null default '', -- Never store exact house number
  radius_meters integer not null default 1000
    check (radius_meters in (500, 1000, 3000)),
  lat double precision,
  lng double precision,
  location_geog extensions.geography(Point, 4326),
  notifications jsonb not null default jsonb_build_object(
    'seguranca', true,
    'sos', true,
    'pets', true,
    'obras', true,
    'clima', true,
    'servicos', true
  ),
  emergency_contacts jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint chk_profile_email check (
    email is null
    or btrim(email) = ''
    or email ~* '^[^\s@]+@[^\s@]+\.[^\s@]+$'
  ),
  constraint chk_profile_contacts_array check (
    jsonb_typeof(emergency_contacts) = 'array'
  ),
  constraint chk_profile_notifications_object check (
    jsonb_typeof(notifications) = 'object'
  ),
  constraint chk_profile_coords_pair check (
    (lat is null and lng is null) or (lat is not null and lng is not null)
  )
);

-- Prevent spoofing another user's phone number (especially the ADM number)
create unique index if not exists idx_profiles_phone_digits_unique
  on public.profiles (phone_digits)
  where length(phone_digits) >= 10;

create index if not exists idx_profiles_location_geog
  on public.profiles using gist (location_geog);

create index if not exists idx_profiles_neighborhood_lower
  on public.profiles (lower(btrim(neighborhood)));

create or replace function public.protect_admin_phone()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_auth_phone text;
  v_jwt_role text;
begin
  v_jwt_role := current_setting('request.jwt.claim.role', true);
  if v_jwt_role = 'service_role' or auth.uid() is null then
    return new;
  end if;

  if public.normalize_phone_br(new.phone) = '41987793974' then
    select public.normalize_phone_br(u.phone)
      into v_auth_phone
    from auth.users u
    where u.id = auth.uid();

    if v_auth_phone is distinct from '41987793974' then
      raise exception 'Este número de telefone é reservado ao administrador verificado.';
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists trg_profiles_updated_at on public.profiles;
create trigger trg_profiles_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

drop trigger if exists trg_profiles_location_geog on public.profiles;
create trigger trg_profiles_location_geog
  before insert or update of lat, lng on public.profiles
  for each row execute function public.sync_location_geog();

drop trigger if exists trg_profiles_protect_admin_phone on public.profiles;
create trigger trg_profiles_protect_admin_phone
  before insert or update of phone on public.profiles
  for each row execute function public.protect_admin_phone();

-- Auto-create blank profile row when a new auth user signs up
create or replace function public.handle_new_auth_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, email, phone)
  values (
    new.id,
    nullif(btrim(coalesce(new.email, '')), ''),
    coalesce(new.phone, '')
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_auth_user();

-- -----------------------------------------------------------------------------
-- 4. Pets Table (3-day check-in lifecycle; author-only resolve/delete)
-- -----------------------------------------------------------------------------
create table if not exists public.pets (
  id uuid primary key default gen_random_uuid(),
  author_id uuid not null references public.profiles (id) on delete cascade,
  author_phone_digits text not null default '',
  name text not null check (length(btrim(name)) >= 1),
  species public.pet_species not null default 'cao',
  breed text not null default '',
  color text not null default '',
  status public.pet_status not null default 'perdido',
  last_seen_street text not null check (length(btrim(last_seen_street)) >= 2),
  neighborhood text not null default '',
  last_seen_time text not null default 'Agora',
  description text not null default '',
  photo_path text, -- Object key inside private bucket `vizinho-photos`
  photo_url text,  -- Optional external fallback URL
  photo_alt text not null default '',
  owner_name text not null,
  contact_phone text not null,
  collar_info text,
  lat double precision not null,
  lng double precision not null,
  location_geog extensions.geography(Point, 4326) not null,
  alert_count integer not null default 1 check (alert_count >= 1),
  last_checked_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint chk_pet_photo_url check (
    photo_url is null or photo_url ~* '^https?://'
  )
);

create index if not exists idx_pets_author_id on public.pets (author_id);
create index if not exists idx_pets_location_geog on public.pets using gist (location_geog);
create index if not exists idx_pets_neighborhood_lower on public.pets (lower(btrim(neighborhood)));
create index if not exists idx_pets_status_checkin on public.pets (status, last_checked_at);

drop trigger if exists trg_pets_updated_at on public.pets;
create trigger trg_pets_updated_at
  before update on public.pets
  for each row execute function public.set_updated_at();

drop trigger if exists trg_pets_location_geog on public.pets;
create trigger trg_pets_location_geog
  before insert or update of lat, lng on public.pets
  for each row execute function public.sync_location_geog();

-- Stamp verified profile phone on pet insert
create or replace function public.stamp_pet_author_phone()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_phone_digits text;
begin
  select p.phone_digits into v_phone_digits
  from public.profiles p
  where p.id = new.author_id;

  new.author_phone_digits := coalesce(v_phone_digits, '');
  return new;
end;
$$;

drop trigger if exists trg_pets_stamp_author_phone on public.pets;
create trigger trg_pets_stamp_author_phone
  before insert on public.pets
  for each row execute function public.stamp_pet_author_phone();

-- -----------------------------------------------------------------------------
-- 5. Alerts Table
--    - seguranca/clima/servicos: expires_at = created_at + 12 hours
--      (hidden from neighbors after 12h, ALWAYS remains visible to author until deleted)
--    - pets: expires_at = NULL (3-day check-in; author-only resolve/delete)
--    - obras: expires_at = NULL (10-day check-in; never auto-expires)
-- -----------------------------------------------------------------------------
create table if not exists public.alerts (
  id uuid primary key default gen_random_uuid(),
  author_id uuid not null references public.profiles (id) on delete cascade,
  author_name text not null,
  author_initials text not null default '?',
  category public.alert_category not null,
  subcategory text not null,
  title text not null check (length(btrim(title)) >= 2),
  description text not null default '',
  street_name text not null check (length(btrim(street_name)) >= 2),
  neighborhood text not null default '',
  status public.alert_status not null default 'ativo',
  is_sos boolean not null default false,
  service_type public.service_type,
  provider_name text,
  photo_path text, -- Object key inside private bucket `vizinho-photos`
  photo_url text,
  photo_alt text,
  pet_id uuid references public.pets (id) on delete cascade,
  lat double precision not null,
  lng double precision not null,
  location_geog extensions.geography(Point, 4326) not null,
  confirmations integer not null default 1 check (confirmations >= 0),
  still_active_votes integer not null default 1 check (still_active_votes >= 0),
  false_alarm_votes integer not null default 0 check (false_alarm_votes >= 0),
  last_checked_at timestamptz not null default now(),
  expires_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint chk_alert_service_fields check (
    (category = 'servicos') or (service_type is null and provider_name is null)
  ),
  constraint chk_alert_photo_url check (
    photo_url is null or photo_url ~* '^https?://'
  )
);

create index if not exists idx_alerts_author_id on public.alerts (author_id);
create index if not exists idx_alerts_location_geog on public.alerts using gist (location_geog);
create index if not exists idx_alerts_neighborhood_lower on public.alerts (lower(btrim(neighborhood)));
create index if not exists idx_alerts_category_created on public.alerts (category, created_at desc);
create index if not exists idx_alerts_expires_at on public.alerts (expires_at);
create index if not exists idx_alerts_pet_id on public.alerts (pet_id) where pet_id is not null;
create index if not exists idx_alerts_obras_checkin on public.alerts (category, last_checked_at)
  where category = 'obras';

create or replace function public.apply_alert_lifecycle()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.category = 'pets' or new.pet_id is not null or new.category = 'obras' then
    new.expires_at := null;
  elsif tg_op = 'INSERT' and new.expires_at is null then
    new.expires_at := coalesce(new.created_at, now()) + interval '12 hours';
  end if;
  return new;
end;
$$;

drop trigger if exists trg_alerts_updated_at on public.alerts;
create trigger trg_alerts_updated_at
  before update on public.alerts
  for each row execute function public.set_updated_at();

drop trigger if exists trg_alerts_location_geog on public.alerts;
create trigger trg_alerts_location_geog
  before insert or update of lat, lng on public.alerts
  for each row execute function public.sync_location_geog();

drop trigger if exists trg_alerts_lifecycle on public.alerts;
create trigger trg_alerts_lifecycle
  before insert or update of category, pet_id on public.alerts
  for each row execute function public.apply_alert_lifecycle();

-- -----------------------------------------------------------------------------
-- 6. Alert / Pet Photographs Metadata Table (1 or many photos per alert/pet)
-- -----------------------------------------------------------------------------
create table if not exists public.alert_photos (
  id uuid primary key default gen_random_uuid(),
  alert_id uuid references public.alerts (id) on delete cascade,
  pet_id uuid references public.pets (id) on delete cascade,
  owner_id uuid not null references public.profiles (id) on delete cascade,
  storage_bucket text not null default 'vizinho-photos'
    check (storage_bucket = 'vizinho-photos'),
  storage_path text not null unique,
  mime_type text not null
    check (mime_type in ('image/jpeg', 'image/png', 'image/webp')),
  size_bytes integer not null
    check (size_bytes > 0 and size_bytes <= 5242880), -- 5 MB max
  alt_text text not null default '',
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  constraint chk_media_target check (alert_id is not null or pet_id is not null),
  constraint chk_media_owner_folder check (
    split_part(storage_path, '/', 1) = owner_id::text
  )
);

create index if not exists idx_alert_photos_alert_id on public.alert_photos (alert_id)
  where alert_id is not null;
create index if not exists idx_alert_photos_pet_id on public.alert_photos (pet_id)
  where pet_id is not null;
create index if not exists idx_alert_photos_owner_id on public.alert_photos (owner_id);

-- -----------------------------------------------------------------------------
-- 7. Community Votes Table
-- -----------------------------------------------------------------------------
create table if not exists public.alert_votes (
  alert_id uuid not null references public.alerts (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  vote public.vote_type not null,
  created_at timestamptz not null default now(),
  primary key (alert_id, user_id)
);

create index if not exists idx_alert_votes_user_id on public.alert_votes (user_id);

-- -----------------------------------------------------------------------------
-- 8. Neighbor Groups & Messages (area-scoped community chat)
-- -----------------------------------------------------------------------------
create table if not exists public.neighbor_groups (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(btrim(name)) >= 2),
  street_scope text not null default '',
  neighborhood text not null default '',
  lat double precision,
  lng double precision,
  location_geog extensions.geography(Point, 4326),
  members_count integer not null default 1 check (members_count >= 0),
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_neighbor_groups_location_geog
  on public.neighbor_groups using gist (location_geog);

drop trigger if exists trg_neighbor_groups_updated_at on public.neighbor_groups;
create trigger trg_neighbor_groups_updated_at
  before update on public.neighbor_groups
  for each row execute function public.set_updated_at();

drop trigger if exists trg_neighbor_groups_location_geog on public.neighbor_groups;
create trigger trg_neighbor_groups_location_geog
  before insert or update of lat, lng on public.neighbor_groups
  for each row execute function public.sync_location_geog();

create table if not exists public.chat_messages (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.neighbor_groups (id) on delete cascade,
  sender_id uuid not null references public.profiles (id) on delete cascade,
  sender_name text not null,
  sender_initials text not null default '?',
  text text not null check (length(btrim(text)) >= 1 and length(text) <= 2000),
  related_alert_id uuid references public.alerts (id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists idx_chat_messages_group_created
  on public.chat_messages (group_id, created_at desc);
