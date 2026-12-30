-- =============================================================================
-- Vizinhô · Migration 001: Extensions, Enums, Core Schema & Auth Profile Trigger
-- Target: Supabase (PostgreSQL + PostGIS)
-- Auth model: Cadastro obrigatório por Primeiro Nome + E-mail + Telefone
--             (Email OTP / Magic Link no Supabase Auth, sem exigir SMS pago).
-- Safe & idempotent: pode ser executado em banco novo ou já existente.
-- =============================================================================

-- Extensions (standard Supabase `extensions` schema)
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
-- 2. Utility Functions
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

create or replace function public.compute_initials(raw text)
returns text
language sql
immutable
set search_path = ''
as $$
  select case
    when parts.cnt = 0 then '?'
    when parts.cnt = 1 then upper(left(parts.arr[1], 2))
    else upper(left(parts.arr[1], 1) || left(parts.arr[parts.cnt], 1))
  end
  from (
    select
      coalesce(array_remove(regexp_split_to_array(btrim(coalesce(raw, '')), '\s+'), ''), array[]::text[]) as arr,
      coalesce(array_length(array_remove(regexp_split_to_array(btrim(coalesce(raw, '')), '\s+'), ''), 1), 0) as cnt
  ) parts;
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

-- Verified ADM check: ONLY confirmed auth.users.phone = 41987793974
-- OR server-assigned raw_app_meta_data.role = 'admin'.
-- Never trusts editable user_metadata or client profile columns.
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

revoke all on function public.is_admin_user() from public, anon;
grant execute on function public.is_admin_user() to authenticated;

-- -----------------------------------------------------------------------------
-- 3. Profiles Table (Primeiro Nome + E-mail + Telefone obrigatórios)
-- -----------------------------------------------------------------------------
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  first_name text not null default '',
  name text not null default '',
  phone text not null default '',
  phone_digits text generated always as (public.normalize_phone_br(phone)) stored,
  email text not null default '',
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
  registered_at timestamptz,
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

-- Safe upgrade columns if migrating from an earlier Vizinhô schema
alter table public.profiles add column if not exists first_name text not null default '';
alter table public.profiles add column if not exists registered_at timestamptz;

-- Backfill first_name for existing rows if empty
update public.profiles
set first_name = split_part(btrim(name), ' ', 1)
where btrim(first_name) = '' and btrim(name) <> '';

alter table public.profiles enable row level security;

-- Prevent spoofing another user's phone number or email
create unique index if not exists idx_profiles_phone_digits_unique
  on public.profiles (phone_digits)
  where length(phone_digits) >= 10;

create unique index if not exists idx_profiles_email_lower_unique
  on public.profiles (lower(btrim(email)))
  where email is not null and btrim(email) <> '';

create index if not exists idx_profiles_location_geog
  on public.profiles using gist (location_geog);

create index if not exists idx_profiles_neighborhood_lower
  on public.profiles (lower(btrim(neighborhood)));

create or replace function public.protect_admin_phone_and_email()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_auth_phone text;
  v_auth_email text;
  v_app_role text;
  v_jwt_role text;
begin
  -- Keep first_name and name synchronized
  if btrim(coalesce(new.first_name, '')) = '' and btrim(coalesce(new.name, '')) <> '' then
    new.first_name := split_part(btrim(new.name), ' ', 1);
  end if;
  if btrim(coalesce(new.name, '')) = '' and btrim(coalesce(new.first_name, '')) <> '' then
    new.name := btrim(new.first_name);
  end if;
  new.initials := public.compute_initials(coalesce(nullif(btrim(new.first_name), ''), new.name));

  -- Stamp registered_at the first time all 3 required fields are complete
  if new.registered_at is null
     and length(btrim(coalesce(new.first_name, ''))) >= 2
     and length(public.normalize_phone_br(new.phone)) >= 10
     and coalesce(new.email, '') ~* '^[^\s@]+@[^\s@]+\.[^\s@]+$' then
    new.registered_at := now();
  end if;

  v_jwt_role := current_setting('request.jwt.claim.role', true);
  if v_jwt_role = 'service_role' then
    return new;
  end if;

  select
    public.normalize_phone_br(u.phone),
    lower(btrim(coalesce(u.email, ''))),
    coalesce(u.raw_app_meta_data ->> 'role', '')
    into v_auth_phone, v_auth_email, v_app_role
  from auth.users u
  where u.id = new.id;

  -- Never allow changing profile email away from the verified auth.users email
  if v_auth_email <> '' and lower(btrim(coalesce(new.email, ''))) <> v_auth_email then
    new.email := v_auth_email;
  end if;

  -- Reserve ADM phone 41987793974 strictly for verified admin account
  if public.normalize_phone_br(new.phone) = '41987793974' then
    if v_auth_phone is distinct from '41987793974' and v_app_role is distinct from 'admin' then
      raise exception 'Este número de telefone é reservado ao administrador verificado.';
    end if;
  end if;

  return new;
end;
$$;

do $$
begin
  if not exists (
    select 1 from pg_trigger t
    join pg_class c on c.oid = t.tgrelid
    join pg_namespace n on n.oid = c.relnamespace
    where t.tgname = 'trg_profiles_updated_at'
      and c.relname = 'profiles' and n.nspname = 'public' and not t.tgisinternal
  ) then
    create trigger trg_profiles_updated_at
      before update on public.profiles
      for each row execute function public.set_updated_at();
  end if;

  if not exists (
    select 1 from pg_trigger t
    join pg_class c on c.oid = t.tgrelid
    join pg_namespace n on n.oid = c.relnamespace
    where t.tgname = 'trg_profiles_location_geog'
      and c.relname = 'profiles' and n.nspname = 'public' and not t.tgisinternal
  ) then
    create trigger trg_profiles_location_geog
      before insert or update of lat, lng on public.profiles
      for each row execute function public.sync_location_geog();
  end if;

  if not exists (
    select 1 from pg_trigger t
    join pg_class c on c.oid = t.tgrelid
    join pg_namespace n on n.oid = c.relnamespace
    where t.tgname = 'trg_profiles_protect_identity'
      and c.relname = 'profiles' and n.nspname = 'public' and not t.tgisinternal
  ) then
    create trigger trg_profiles_protect_identity
      before insert or update on public.profiles
      for each row execute function public.protect_admin_phone_and_email();
  end if;
end $$;

-- Auto-create / hydrate profile row from auth.users (first_name + email + phone)
-- Protects ADM phone from unverified raw_user_meta_data spoofing and handles
-- duplicate phone gracefully so Supabase Auth signup never crashes.
create or replace function public.handle_new_auth_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_first_name text;
  v_name text;
  v_email text;
  v_phone text;
  v_digits text;
  v_is_verified_admin boolean;
begin
  v_first_name := btrim(coalesce(
    nullif(new.raw_user_meta_data ->> 'first_name', ''),
    split_part(coalesce(new.raw_user_meta_data ->> 'name', ''), ' ', 1),
    ''
  ));
  v_name := btrim(coalesce(
    nullif(new.raw_user_meta_data ->> 'name', ''),
    v_first_name,
    ''
  ));
  v_email := lower(btrim(coalesce(new.email, '')));
  v_is_verified_admin := (
    public.normalize_phone_br(new.phone) = '41987793974'
    or coalesce(new.raw_app_meta_data ->> 'role', '') = 'admin'
  );

  v_phone := btrim(coalesce(
    nullif(new.phone, ''),
    nullif(new.raw_user_meta_data ->> 'phone', ''),
    ''
  ));
  v_digits := public.normalize_phone_br(v_phone);

  -- Never let unverified signup metadata claim the ADM phone number
  if v_digits = '41987793974' and not v_is_verified_admin then
    v_phone := '';
    v_digits := '';
  end if;

  -- Avoid failing auth.users insert if the metadata phone already exists
  if length(v_digits) >= 10 and exists (
    select 1 from public.profiles p
    where p.phone_digits = v_digits and p.id <> new.id
  ) then
    v_phone := '';
    v_digits := '';
  end if;

  insert into public.profiles (
    id,
    first_name,
    name,
    email,
    phone,
    initials,
    registered_at
  )
  values (
    new.id,
    v_first_name,
    v_name,
    v_email,
    v_phone,
    public.compute_initials(coalesce(nullif(v_first_name, ''), v_name)),
    case
      when length(v_first_name) >= 2
           and length(v_digits) >= 10
           and v_email ~* '^[^\s@]+@[^\s@]+\.[^\s@]+$'
        then now()
      else null
    end
  )
  on conflict (id) do update
    set
      email = case when excluded.email <> '' then excluded.email else public.profiles.email end,
      first_name = case when btrim(public.profiles.first_name) = '' then excluded.first_name else public.profiles.first_name end,
      name = case when btrim(public.profiles.name) = '' then excluded.name else public.profiles.name end,
      phone = case when length(public.profiles.phone_digits) < 10 then excluded.phone else public.profiles.phone end;

  return new;
end;
$$;

do $$
begin
  if not exists (
    select 1 from pg_trigger t
    join pg_class c on c.oid = t.tgrelid
    join pg_namespace n on n.oid = c.relnamespace
    where t.tgname = 'on_auth_user_created'
      and c.relname = 'users' and n.nspname = 'auth' and not t.tgisinternal
  ) then
    create trigger on_auth_user_created
      after insert on auth.users
      for each row execute function public.handle_new_auth_user();
  end if;
end $$;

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

alter table public.pets enable row level security;

create index if not exists idx_pets_author_id on public.pets (author_id);
create index if not exists idx_pets_location_geog on public.pets using gist (location_geog);
create index if not exists idx_pets_neighborhood_lower on public.pets (lower(btrim(neighborhood)));
create index if not exists idx_pets_status_checkin on public.pets (status, last_checked_at);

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

do $$
begin
  if not exists (
    select 1 from pg_trigger t
    join pg_class c on c.oid = t.tgrelid
    join pg_namespace n on n.oid = c.relnamespace
    where t.tgname = 'trg_pets_updated_at'
      and c.relname = 'pets' and n.nspname = 'public' and not t.tgisinternal
  ) then
    create trigger trg_pets_updated_at
      before update on public.pets
      for each row execute function public.set_updated_at();
  end if;

  if not exists (
    select 1 from pg_trigger t
    join pg_class c on c.oid = t.tgrelid
    join pg_namespace n on n.oid = c.relnamespace
    where t.tgname = 'trg_pets_location_geog'
      and c.relname = 'pets' and n.nspname = 'public' and not t.tgisinternal
  ) then
    create trigger trg_pets_location_geog
      before insert or update of lat, lng on public.pets
      for each row execute function public.sync_location_geog();
  end if;

  if not exists (
    select 1 from pg_trigger t
    join pg_class c on c.oid = t.tgrelid
    join pg_namespace n on n.oid = c.relnamespace
    where t.tgname = 'trg_pets_stamp_author_phone'
      and c.relname = 'pets' and n.nspname = 'public' and not t.tgisinternal
  ) then
    create trigger trg_pets_stamp_author_phone
      before insert on public.pets
      for each row execute function public.stamp_pet_author_phone();
  end if;
end $$;

-- -----------------------------------------------------------------------------
-- 5. Alerts Table
--    - seguranca/clima/servicos: expires_at = created_at + 12 hours
--      (hidden from neighbors after 12h, ALWAYS visible to author until deleted)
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

alter table public.alerts enable row level security;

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

do $$
begin
  if not exists (
    select 1 from pg_trigger t
    join pg_class c on c.oid = t.tgrelid
    join pg_namespace n on n.oid = c.relnamespace
    where t.tgname = 'trg_alerts_updated_at'
      and c.relname = 'alerts' and n.nspname = 'public' and not t.tgisinternal
  ) then
    create trigger trg_alerts_updated_at
      before update on public.alerts
      for each row execute function public.set_updated_at();
  end if;

  if not exists (
    select 1 from pg_trigger t
    join pg_class c on c.oid = t.tgrelid
    join pg_namespace n on n.oid = c.relnamespace
    where t.tgname = 'trg_alerts_location_geog'
      and c.relname = 'alerts' and n.nspname = 'public' and not t.tgisinternal
  ) then
    create trigger trg_alerts_location_geog
      before insert or update of lat, lng on public.alerts
      for each row execute function public.sync_location_geog();
  end if;

  if not exists (
    select 1 from pg_trigger t
    join pg_class c on c.oid = t.tgrelid
    join pg_namespace n on n.oid = c.relnamespace
    where t.tgname = 'trg_alerts_lifecycle'
      and c.relname = 'alerts' and n.nspname = 'public' and not t.tgisinternal
  ) then
    create trigger trg_alerts_lifecycle
      before insert or update of category, pet_id on public.alerts
      for each row execute function public.apply_alert_lifecycle();
  end if;
end $$;

-- -----------------------------------------------------------------------------
-- 6. Alert / Pet Photographs Metadata Table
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

alter table public.alert_photos enable row level security;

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

alter table public.alert_votes enable row level security;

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

alter table public.neighbor_groups enable row level security;

create index if not exists idx_neighbor_groups_location_geog
  on public.neighbor_groups using gist (location_geog);

do $$
begin
  if not exists (
    select 1 from pg_trigger t
    join pg_class c on c.oid = t.tgrelid
    join pg_namespace n on n.oid = c.relnamespace
    where t.tgname = 'trg_neighbor_groups_updated_at'
      and c.relname = 'neighbor_groups' and n.nspname = 'public' and not t.tgisinternal
  ) then
    create trigger trg_neighbor_groups_updated_at
      before update on public.neighbor_groups
      for each row execute function public.set_updated_at();
  end if;

  if not exists (
    select 1 from pg_trigger t
    join pg_class c on c.oid = t.tgrelid
    join pg_namespace n on n.oid = c.relnamespace
    where t.tgname = 'trg_neighbor_groups_location_geog'
      and c.relname = 'neighbor_groups' and n.nspname = 'public' and not t.tgisinternal
  ) then
    create trigger trg_neighbor_groups_location_geog
      before insert or update of lat, lng on public.neighbor_groups
      for each row execute function public.sync_location_geog();
  end if;
end $$;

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

alter table public.chat_messages enable row level security;

create index if not exists idx_chat_messages_group_created
  on public.chat_messages (group_id, created_at desc);
