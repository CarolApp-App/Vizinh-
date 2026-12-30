-- =============================================================================
-- Vizinhô · Migration 004: Auth Profile RPCs, Area Feeds, Voting & Admin Report
--
-- Nota: o Supabase SQL Editor pode exibir um aviso de confirmação por causa
-- dos comandos `DELETE` dentro das funções `resolve_alert`, `resolve_pet` e
-- `vote_alert` (necessários para apagar o aviso ao marcar como resolvido).
-- Esses comandos NÃO são executados ao rodar a migration.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. Account & Profile RPCs (Primeiro Nome + E-mail + Telefone)
-- -----------------------------------------------------------------------------
create or replace function public.get_my_profile()
returns table (
  id uuid,
  first_name text,
  name text,
  email text,
  phone text,
  phone_digits text,
  initials text,
  neighborhood text,
  base_street text,
  radius_meters integer,
  lat double precision,
  lng double precision,
  notifications jsonb,
  emergency_contacts jsonb,
  is_complete boolean,
  is_admin boolean,
  registered_at timestamptz,
  updated_at timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    p.id,
    p.first_name,
    p.name,
    p.email,
    p.phone,
    p.phone_digits,
    p.initials,
    p.neighborhood,
    p.base_street,
    p.radius_meters,
    p.lat,
    p.lng,
    p.notifications,
    p.emergency_contacts,
    public.has_complete_profile() as is_complete,
    public.is_admin_user() as is_admin,
    p.registered_at,
    p.updated_at
  from public.profiles p
  where p.id = auth.uid();
$$;

create or replace function public.register_or_update_profile(
  p_first_name text,
  p_email text,
  p_phone text,
  p_neighborhood text default '',
  p_base_street text default '',
  p_radius_meters integer default 1000,
  p_lat double precision default null,
  p_lng double precision default null,
  p_notifications jsonb default null,
  p_emergency_contacts jsonb default null
)
returns table (
  id uuid,
  first_name text,
  name text,
  email text,
  phone text,
  phone_digits text,
  initials text,
  neighborhood text,
  base_street text,
  radius_meters integer,
  lat double precision,
  lng double precision,
  notifications jsonb,
  emergency_contacts jsonb,
  is_complete boolean,
  is_admin boolean,
  registered_at timestamptz,
  updated_at timestamptz
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_auth_email text;
  v_first_name text := btrim(coalesce(p_first_name, ''));
  v_email text := lower(btrim(coalesce(p_email, '')));
  v_phone text := btrim(coalesce(p_phone, ''));
  v_digits text := public.normalize_phone_br(v_phone);
  v_radius integer := case when p_radius_meters in (500, 1000, 3000) then p_radius_meters else 1000 end;
begin
  if v_uid is null then
    raise exception 'Usuário não autenticado.' using errcode = '42501';
  end if;

  if length(v_first_name) < 2 then
    raise exception 'Informe seu primeiro nome (mínimo 2 letras).' using errcode = '22023';
  end if;

  if length(v_digits) < 10 then
    raise exception 'Informe um telefone válido com DDD.' using errcode = '22023';
  end if;

  -- Prefer the verified auth.users email whenever present
  select lower(btrim(coalesce(u.email, '')))
    into v_auth_email
  from auth.users u
  where u.id = v_uid;

  if coalesce(v_auth_email, '') <> '' then
    v_email := v_auth_email;
  end if;

  if v_email !~* '^[^\s@]+@[^\s@]+\.[^\s@]+$' then
    raise exception 'Informe um e-mail válido.' using errcode = '22023';
  end if;

  -- Reject ADM phone spoofing
  if v_digits = '41987793974' and not public.is_admin_user() then
    raise exception 'Este número de telefone é reservado ao administrador verificado.' using errcode = '42501';
  end if;

  -- Reject phone already belonging to another registered profile
  if exists (
    select 1 from public.profiles pr
    where pr.phone_digits = v_digits and pr.id <> v_uid
  ) then
    raise exception 'Este telefone já está cadastrado em outra conta.' using errcode = '23505';
  end if;

  insert into public.profiles (
    id,
    first_name,
    name,
    email,
    phone,
    initials,
    neighborhood,
    base_street,
    radius_meters,
    lat,
    lng,
    notifications,
    emergency_contacts,
    registered_at
  )
  values (
    v_uid,
    v_first_name,
    v_first_name,
    v_email,
    v_phone,
    public.compute_initials(v_first_name),
    btrim(coalesce(p_neighborhood, '')),
    btrim(coalesce(p_base_street, '')),
    v_radius,
    p_lat,
    p_lng,
    coalesce(p_notifications, jsonb_build_object(
      'seguranca', true,
      'sos', true,
      'pets', true,
      'obras', true,
      'clima', true,
      'servicos', true
    )),
    coalesce(p_emergency_contacts, '[]'::jsonb),
    now()
  )
  on conflict (id) do update
    set
      first_name = excluded.first_name,
      name = excluded.name,
      email = excluded.email,
      phone = excluded.phone,
      initials = excluded.initials,
      neighborhood = case
        when btrim(coalesce(p_neighborhood, '')) <> '' then excluded.neighborhood
        else public.profiles.neighborhood
      end,
      base_street = case
        when btrim(coalesce(p_base_street, '')) <> '' then excluded.base_street
        else public.profiles.base_street
      end,
      radius_meters = excluded.radius_meters,
      lat = coalesce(p_lat, public.profiles.lat),
      lng = coalesce(p_lng, public.profiles.lng),
      notifications = coalesce(p_notifications, public.profiles.notifications),
      emergency_contacts = coalesce(p_emergency_contacts, public.profiles.emergency_contacts),
      registered_at = coalesce(public.profiles.registered_at, now());

  return query select * from public.get_my_profile();
end;
$$;

-- -----------------------------------------------------------------------------
-- 2. Visible Alerts Feed (same area & not expired, OR authored by current user)
-- -----------------------------------------------------------------------------
create or replace function public.get_visible_alerts(
  p_category public.alert_category default null
)
returns table (
  id uuid,
  author_id uuid,
  author_name text,
  author_initials text,
  category public.alert_category,
  subcategory text,
  title text,
  description text,
  street_name text,
  neighborhood text,
  status public.alert_status,
  is_sos boolean,
  service_type public.service_type,
  provider_name text,
  photo_path text,
  photo_url text,
  photo_alt text,
  pet_id uuid,
  lat double precision,
  lng double precision,
  distance_meters integer,
  confirmations integer,
  still_active_votes integer,
  false_alarm_votes integer,
  user_vote public.vote_type,
  is_author boolean,
  can_resolve boolean,
  is_expired boolean,
  last_checked_at timestamptz,
  expires_at timestamptz,
  created_at timestamptz,
  photos jsonb
)
language sql
stable
security definer
set search_path = ''
as $$
  with viewer as (
    select p.id, p.location_geog, p.radius_meters, p.neighborhood
    from public.profiles p
    where p.id = auth.uid()
  )
  select
    a.id,
    a.author_id,
    a.author_name,
    a.author_initials,
    a.category,
    a.subcategory,
    a.title,
    a.description,
    a.street_name,
    a.neighborhood,
    a.status,
    a.is_sos,
    a.service_type,
    a.provider_name,
    a.photo_path,
    a.photo_url,
    a.photo_alt,
    a.pet_id,
    a.lat,
    a.lng,
    case
      when v.location_geog is not null then
        round(extensions.ST_Distance(v.location_geog, a.location_geog))::integer
      else 0
    end as distance_meters,
    a.confirmations,
    a.still_active_votes,
    a.false_alarm_votes,
    av.vote as user_vote,
    (a.author_id = auth.uid()) as is_author,
    public.can_resolve_alert(a.id) as can_resolve,
    (a.expires_at is not null and a.expires_at <= now()) as is_expired,
    a.last_checked_at,
    a.expires_at,
    a.created_at,
    coalesce(
      (
        select jsonb_agg(
          jsonb_build_object(
            'id', ap.id,
            'storage_path', ap.storage_path,
            'mime_type', ap.mime_type,
            'size_bytes', ap.size_bytes,
            'alt_text', ap.alt_text,
            'sort_order', ap.sort_order
          )
          order by ap.sort_order asc, ap.created_at asc
        )
        from public.alert_photos ap
        where ap.alert_id = a.id
      ),
      '[]'::jsonb
    ) as photos
  from public.alerts a
  cross join viewer v
  left join public.alert_votes av
    on av.alert_id = a.id and av.user_id = auth.uid()
  where
    (p_category is null or a.category = p_category)
    and (
      a.author_id = auth.uid()
      or (
        (a.expires_at is null or a.expires_at > now())
        and public.is_in_user_area(a.location_geog, a.neighborhood)
      )
    )
  order by a.is_sos desc, a.created_at desc;
$$;

-- -----------------------------------------------------------------------------
-- 3. Visible Pets Board (same area OR authored by current user)
-- -----------------------------------------------------------------------------
create or replace function public.get_visible_pets(
  p_species public.pet_species default null,
  p_status public.pet_status default null
)
returns table (
  id uuid,
  author_id uuid,
  name text,
  species public.pet_species,
  breed text,
  color text,
  status public.pet_status,
  last_seen_street text,
  neighborhood text,
  last_seen_time text,
  description text,
  photo_path text,
  photo_url text,
  photo_alt text,
  owner_name text,
  contact_phone text,
  collar_info text,
  lat double precision,
  lng double precision,
  distance_meters integer,
  alert_count integer,
  is_author boolean,
  last_checked_at timestamptz,
  created_at timestamptz,
  photos jsonb
)
language sql
stable
security definer
set search_path = ''
as $$
  with viewer as (
    select p.location_geog
    from public.profiles p
    where p.id = auth.uid()
  )
  select
    p.id,
    p.author_id,
    p.name,
    p.species,
    p.breed,
    p.color,
    p.status,
    p.last_seen_street,
    p.neighborhood,
    p.last_seen_time,
    p.description,
    p.photo_path,
    p.photo_url,
    p.photo_alt,
    p.owner_name,
    p.contact_phone,
    p.collar_info,
    p.lat,
    p.lng,
    case
      when v.location_geog is not null then
        round(extensions.ST_Distance(v.location_geog, p.location_geog))::integer
      else 0
    end as distance_meters,
    p.alert_count,
    (p.author_id = auth.uid()) as is_author,
    p.last_checked_at,
    p.created_at,
    coalesce(
      (
        select jsonb_agg(
          jsonb_build_object(
            'id', ap.id,
            'storage_path', ap.storage_path,
            'mime_type', ap.mime_type,
            'size_bytes', ap.size_bytes,
            'alt_text', ap.alt_text,
            'sort_order', ap.sort_order
          )
          order by ap.sort_order asc, ap.created_at asc
        )
        from public.alert_photos ap
        where ap.pet_id = p.id
      ),
      '[]'::jsonb
    ) as photos
  from public.pets p
  cross join viewer v
  where
    (p_species is null or p.species = p_species)
    and (p_status is null or p.status = p_status)
    and (
      p.author_id = auth.uid()
      or public.is_in_user_area(p.location_geog, p.neighborhood)
    )
  order by p.created_at desc;
$$;

-- -----------------------------------------------------------------------------
-- 4. Resolve & Delete Helpers (return storage_paths so client removes files)
-- -----------------------------------------------------------------------------
create or replace function public.resolve_alert(p_alert_id uuid)
returns text[]
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_alert public.alerts%rowtype;
  v_paths text[];
begin
  select * into v_alert
  from public.alerts
  where id = p_alert_id;

  if not found then
    raise exception 'Alerta não encontrado.' using errcode = 'P0002';
  end if;

  if not public.can_resolve_alert(p_alert_id) then
    raise exception 'Somente quem incluiu o aviso pode marcar como resolvido.'
      using errcode = '42501';
  end if;

  select coalesce(array_agg(distinct s.path), array[]::text[])
    into v_paths
  from (
    select v_alert.photo_path as path where v_alert.photo_path is not null
    union
    select ap.storage_path from public.alert_photos ap where ap.alert_id = p_alert_id
    union
    select p.photo_path from public.pets p
      where v_alert.pet_id is not null and p.id = v_alert.pet_id and p.photo_path is not null
    union
    select ap.storage_path from public.alert_photos ap
      where v_alert.pet_id is not null and ap.pet_id = v_alert.pet_id
  ) s;

  delete from public.pending_photo_deletions where expires_at <= now();
  if array_length(v_paths, 1) > 0 then
    insert into public.pending_photo_deletions (storage_path, allowed_user_id)
    select unnest(v_paths), auth.uid()
    on conflict (storage_path, allowed_user_id) do update
      set expires_at = now() + interval '15 minutes';
  end if;

  if v_alert.pet_id is not null then
    delete from public.pets
    where id = v_alert.pet_id and author_id = auth.uid();
    if not found then
      raise exception 'Somente quem cadastrou este pet pode marcar como resolvido.'
        using errcode = '42501';
    end if;
  else
    delete from public.alerts where id = p_alert_id;
  end if;

  return v_paths;
end;
$$;

create or replace function public.resolve_pet(p_pet_id uuid)
returns text[]
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_pet public.pets%rowtype;
  v_paths text[];
begin
  select * into v_pet
  from public.pets
  where id = p_pet_id;

  if not found then
    raise exception 'Pet não encontrado.' using errcode = 'P0002';
  end if;

  if v_pet.author_id <> auth.uid() then
    raise exception 'Somente quem cadastrou este pet pode marcar como resolvido.'
      using errcode = '42501';
  end if;

  select coalesce(array_agg(distinct s.path), array[]::text[])
    into v_paths
  from (
    select v_pet.photo_path as path where v_pet.photo_path is not null
    union
    select ap.storage_path from public.alert_photos ap where ap.pet_id = p_pet_id
    union
    select a.photo_path from public.alerts a
      where a.pet_id = p_pet_id and a.photo_path is not null
    union
    select ap.storage_path from public.alert_photos ap
      join public.alerts a on a.id = ap.alert_id
      where a.pet_id = p_pet_id
  ) s;

  delete from public.pets where id = p_pet_id;
  return v_paths;
end;
$$;

-- -----------------------------------------------------------------------------
-- 5. Atomic Community Voting RPC
-- -----------------------------------------------------------------------------
create or replace function public.vote_alert(
  p_alert_id uuid,
  p_vote public.vote_type
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_prev public.vote_type;
  v_paths text[];
  v_alert public.alerts%rowtype;
begin
  if auth.uid() is null then
    raise exception 'Usuário não autenticado.' using errcode = '42501';
  end if;

  if p_vote = 'resolved' then
    v_paths := public.resolve_alert(p_alert_id);
    return jsonb_build_object(
      'deleted', true,
      'storage_paths_to_remove', to_jsonb(v_paths)
    );
  end if;

  if not public.can_view_alert(p_alert_id) then
    raise exception 'Alerta não disponível na sua área.' using errcode = '42501';
  end if;

  select vote into v_prev
  from public.alert_votes
  where alert_id = p_alert_id and user_id = auth.uid();

  if v_prev = p_vote then
    delete from public.alert_votes
    where alert_id = p_alert_id and user_id = auth.uid();
  else
    insert into public.alert_votes (alert_id, user_id, vote)
    values (p_alert_id, auth.uid(), p_vote)
    on conflict (alert_id, user_id) do update
      set vote = excluded.vote,
          created_at = now();
  end if;

  update public.alerts a
  set
    confirmations = 1 + (
      select count(*)::integer from public.alert_votes av
      where av.alert_id = p_alert_id and av.vote = 'confirm'
    ),
    still_active_votes = 1 + (
      select count(*)::integer from public.alert_votes av
      where av.alert_id = p_alert_id and av.vote = 'active'
    ),
    false_alarm_votes = (
      select count(*)::integer from public.alert_votes av
      where av.alert_id = p_alert_id and av.vote = 'false'
    ),
    status = case
      when p_vote = 'false' and v_prev is distinct from 'false' then 'falso_alarme'::public.alert_status
      when p_vote = 'active' and v_prev is distinct from 'active' then 'ativo'::public.alert_status
      else a.status
    end
  where a.id = p_alert_id
  returning * into v_alert;

  return jsonb_build_object(
    'deleted', false,
    'alert_id', v_alert.id,
    'status', v_alert.status,
    'confirmations', v_alert.confirmations,
    'still_active_votes', v_alert.still_active_votes,
    'false_alarm_votes', v_alert.false_alarm_votes,
    'user_vote', case when v_prev = p_vote then null else p_vote end
  );
end;
$$;

-- -----------------------------------------------------------------------------
-- 6. Lifecycle Check-ins (3 days for Pets, 10 days for Obras)
-- -----------------------------------------------------------------------------
create or replace function public.renew_pet_alert(p_pet_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.pets
  set
    last_checked_at = now(),
    last_seen_time = 'Renovado agora',
    alert_count = alert_count + 1
  where id = p_pet_id and author_id = auth.uid();

  if not found then
    raise exception 'Somente o autor pode renovar o aviso deste pet.'
      using errcode = '42501';
  end if;

  update public.alerts
  set
    last_checked_at = now(),
    status = 'ativo',
    still_active_votes = still_active_votes + 1
  where pet_id = p_pet_id and author_id = auth.uid();
end;
$$;

create or replace function public.confirm_work_active(p_alert_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.can_view_alert(p_alert_id) then
    raise exception 'Obra não visível na sua área.' using errcode = '42501';
  end if;

  update public.alerts
  set
    last_checked_at = now(),
    status = 'ativo',
    still_active_votes = still_active_votes + 1
  where id = p_alert_id and category = 'obras';

  if not found then
    raise exception 'Aviso de obra não encontrado.' using errcode = 'P0002';
  end if;
end;
$$;

create or replace function public.get_pending_checkins()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'pets_due', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'id', p.id,
          'name', p.name,
          'last_seen_street', p.last_seen_street,
          'last_checked_at', p.last_checked_at
        )
        order by p.last_checked_at asc
      )
      from public.pets p
      where p.author_id = auth.uid()
        and p.status = 'perdido'
        and p.last_checked_at <= now() - interval '3 days'
    ), '[]'::jsonb),
    'obras_due', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'id', a.id,
          'title', a.title,
          'street_name', a.street_name,
          'last_checked_at', a.last_checked_at
        )
        order by a.last_checked_at asc
      )
      from public.alerts a
      where a.category = 'obras'
        and a.author_id = auth.uid()
        and a.status in ('ativo', 'verificacao')
        and a.last_checked_at <= now() - interval '10 days'
    ), '[]'::jsonb)
  );
$$;

-- -----------------------------------------------------------------------------
-- 7. Exclusive ADM Report RPC (ONLY verified ADM: phone 41987793974 or role='admin')
-- -----------------------------------------------------------------------------
create or replace function public.admin_list_profiles()
returns table (
  id uuid,
  first_name text,
  name text,
  phone text,
  phone_digits text,
  email text,
  neighborhood text,
  base_street text,
  radius_meters integer,
  registered_at timestamptz,
  created_at timestamptz,
  updated_at timestamptz
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.is_admin_user() then
    raise exception 'Acesso negado: relatório exclusivo do administrador.'
      using errcode = '42501';
  end if;

  return query
  select
    p.id,
    p.first_name,
    p.name,
    p.phone,
    p.phone_digits,
    p.email,
    p.neighborhood,
    p.base_street,
    p.radius_meters,
    p.registered_at,
    p.created_at,
    p.updated_at
  from public.profiles p
  order by p.updated_at desc;
end;
$$;

-- Lock down execute privileges on all RPCs (never grant to anon/public)
revoke all on function public.get_my_profile() from public, anon;
revoke all on function public.register_or_update_profile(text, text, text, text, text, integer, double precision, double precision, jsonb, jsonb) from public, anon;
revoke all on function public.get_visible_alerts(public.alert_category) from public, anon;
revoke all on function public.get_visible_pets(public.pet_species, public.pet_status) from public, anon;
revoke all on function public.resolve_alert(uuid) from public, anon;
revoke all on function public.resolve_pet(uuid) from public, anon;
revoke all on function public.vote_alert(uuid, public.vote_type) from public, anon;
revoke all on function public.renew_pet_alert(uuid) from public, anon;
revoke all on function public.confirm_work_active(uuid) from public, anon;
revoke all on function public.get_pending_checkins() from public, anon;
revoke all on function public.admin_list_profiles() from public, anon;

grant execute on function public.get_my_profile() to authenticated;
grant execute on function public.register_or_update_profile(text, text, text, text, text, integer, double precision, double precision, jsonb, jsonb) to authenticated;
grant execute on function public.get_visible_alerts(public.alert_category) to authenticated;
grant execute on function public.get_visible_pets(public.pet_species, public.pet_status) to authenticated;
grant execute on function public.resolve_alert(uuid) to authenticated;
grant execute on function public.resolve_pet(uuid) to authenticated;
grant execute on function public.vote_alert(uuid, public.vote_type) to authenticated;
grant execute on function public.renew_pet_alert(uuid) to authenticated;
grant execute on function public.confirm_work_active(uuid) to authenticated;
grant execute on function public.get_pending_checkins() to authenticated;
grant execute on function public.admin_list_profiles() to authenticated;

-- -----------------------------------------------------------------------------
-- 8. Realtime Publication (respects RLS automatically in Supabase)
-- -----------------------------------------------------------------------------
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    begin
      alter publication supabase_realtime add table public.alerts;
    exception when duplicate_object then null;
    end;
    begin
      alter publication supabase_realtime add table public.pets;
    exception when duplicate_object then null;
    end;
    begin
      alter publication supabase_realtime add table public.chat_messages;
    exception when duplicate_object then null;
    end;
  end if;
end $$;
