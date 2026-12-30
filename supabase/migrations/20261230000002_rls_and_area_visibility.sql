-- =============================================================================
-- Vizinhô · Migration 002: Row Level Security (Area Visibility + Author Rules)
--
-- Core rules enforced on the server (database level):
--   1. Alerts are ONLY visible to users in the same geographic area (within
--      the viewer's radius_meters via PostGIS ST_DWithin, or matching
--      neighborhood when coordinates are not set) AND while not expired.
--   2. Alerts ALWAYS remain visible to the user who created them (author_id =
--      auth.uid()), even after 12h or if the author moves to another area,
--      until explicitly resolved/deleted.
--   3. Only users with first name + valid phone (10+ digits) can publish
--      alerts, pets, or photos.
--   4. Only the author of a Pet can mark it as resolved/delete it.
--   5. Non-pet alerts can be marked resolved (deleted) by the author or by
--      a neighbor inside the same area.
--   6. Only the verified ADM phone (41987793974) can read all profiles.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. Visibility & Eligibility Helper Functions (single source of truth)
-- -----------------------------------------------------------------------------

create or replace function public.has_complete_profile()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.profiles p
    where p.id = auth.uid()
      and length(btrim(p.name)) >= 2
      and length(p.phone_digits) >= 10
  );
$$;

create or replace function public.is_in_user_area(
  target_geog extensions.geography,
  target_neighborhood text default ''
)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_viewer_geog extensions.geography;
  v_viewer_radius integer;
  v_viewer_neighborhood text;
begin
  if auth.uid() is null then
    return false;
  end if;

  select p.location_geog, p.radius_meters, p.neighborhood
    into v_viewer_geog, v_viewer_radius, v_viewer_neighborhood
  from public.profiles p
  where p.id = auth.uid();

  if not found then
    return false;
  end if;

  -- Primary check: exact geodesic radius via PostGIS ST_DWithin
  if v_viewer_geog is not null and target_geog is not null then
    return extensions.ST_DWithin(
      v_viewer_geog,
      target_geog,
      coalesce(v_viewer_radius, 1000)
    );
  end if;

  -- Fallback when coordinates are absent: strict neighborhood name match
  if btrim(coalesce(v_viewer_neighborhood, '')) <> ''
     and btrim(coalesce(target_neighborhood, '')) <> '' then
    return lower(btrim(v_viewer_neighborhood)) = lower(btrim(target_neighborhood));
  end if;

  -- Fail closed: users without location/neighborhood cannot see other areas
  return false;
end;
$$;

create or replace function public.can_view_alert(p_alert_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.alerts a
    where a.id = p_alert_id
      and (
        -- Author ALWAYS sees their own alert until it is closed/deleted
        a.author_id = auth.uid()
        -- Neighbors only see non-expired alerts inside their area
        or (
          (a.expires_at is null or a.expires_at > now())
          and public.is_in_user_area(a.location_geog, a.neighborhood)
        )
      )
  );
$$;

create or replace function public.can_view_pet(p_pet_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.pets p
    where p.id = p_pet_id
      and (
        p.author_id = auth.uid()
        or public.is_in_user_area(p.location_geog, p.neighborhood)
      )
  );
$$;

create or replace function public.can_resolve_alert(p_alert_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.alerts a
    where a.id = p_alert_id
      and (
        a.author_id = auth.uid()
        or (
          a.category <> 'pets'
          and a.pet_id is null
          and (a.expires_at is null or a.expires_at > now())
          and public.is_in_user_area(a.location_geog, a.neighborhood)
        )
      )
  );
$$;

revoke all on function public.has_complete_profile() from public;
revoke all on function public.is_in_user_area(extensions.geography, text) from public;
revoke all on function public.can_view_alert(uuid) from public;
revoke all on function public.can_view_pet(uuid) from public;
revoke all on function public.can_resolve_alert(uuid) from public;

grant execute on function public.has_complete_profile() to authenticated;
grant execute on function public.is_in_user_area(extensions.geography, text) to authenticated;
grant execute on function public.can_view_alert(uuid) to authenticated;
grant execute on function public.can_view_pet(uuid) to authenticated;
grant execute on function public.can_resolve_alert(uuid) to authenticated;

-- -----------------------------------------------------------------------------
-- 2. Enable RLS on Every Application Table
-- -----------------------------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.pets enable row level security;
alter table public.alerts enable row level security;
alter table public.alert_photos enable row level security;
alter table public.alert_votes enable row level security;
alter table public.neighbor_groups enable row level security;
alter table public.chat_messages enable row level security;

-- -----------------------------------------------------------------------------
-- 3. Policies: profiles
-- -----------------------------------------------------------------------------
drop policy if exists profiles_select_own_or_admin on public.profiles;
create policy profiles_select_own_or_admin
  on public.profiles
  for select
  to authenticated
  using (id = auth.uid() or public.is_admin_user());

drop policy if exists profiles_insert_own on public.profiles;
create policy profiles_insert_own
  on public.profiles
  for insert
  to authenticated
  with check (id = auth.uid());

drop policy if exists profiles_update_own on public.profiles;
create policy profiles_update_own
  on public.profiles
  for update
  to authenticated
  using (id = auth.uid())
  with check (id = auth.uid());

drop policy if exists profiles_delete_own on public.profiles;
create policy profiles_delete_own
  on public.profiles
  for delete
  to authenticated
  using (id = auth.uid());

-- -----------------------------------------------------------------------------
-- 4. Policies: pets (author always sees + same-area neighbors; author-only delete)
-- -----------------------------------------------------------------------------
drop policy if exists pets_select_author_or_area on public.pets;
create policy pets_select_author_or_area
  on public.pets
  for select
  to authenticated
  using (
    author_id = auth.uid()
    or public.is_in_user_area(location_geog, neighborhood)
  );

drop policy if exists pets_insert_complete_profile on public.pets;
create policy pets_insert_complete_profile
  on public.pets
  for insert
  to authenticated
  with check (
    author_id = auth.uid()
    and public.has_complete_profile()
  );

drop policy if exists pets_update_author_only on public.pets;
create policy pets_update_author_only
  on public.pets
  for update
  to authenticated
  using (author_id = auth.uid())
  with check (author_id = auth.uid());

-- Strictly ONLY the creator of the pet can mark it resolved/delete it
drop policy if exists pets_delete_author_only on public.pets;
create policy pets_delete_author_only
  on public.pets
  for delete
  to authenticated
  using (author_id = auth.uid());

-- -----------------------------------------------------------------------------
-- 5. Policies: alerts (author always sees until closed + same-area neighbors)
-- -----------------------------------------------------------------------------
drop policy if exists alerts_select_author_or_area on public.alerts;
create policy alerts_select_author_or_area
  on public.alerts
  for select
  to authenticated
  using (
    author_id = auth.uid()
    or (
      (expires_at is null or expires_at > now())
      and public.is_in_user_area(location_geog, neighborhood)
    )
  );

drop policy if exists alerts_insert_complete_profile on public.alerts;
create policy alerts_insert_complete_profile
  on public.alerts
  for insert
  to authenticated
  with check (
    author_id = auth.uid()
    and public.has_complete_profile()
    and (
      pet_id is null
      or exists (
        select 1 from public.pets p
        where p.id = pet_id and p.author_id = auth.uid()
      )
    )
  );

drop policy if exists alerts_update_author_only on public.alerts;
create policy alerts_update_author_only
  on public.alerts
  for update
  to authenticated
  using (author_id = auth.uid())
  with check (
    author_id = auth.uid()
    and (
      pet_id is null
      or exists (
        select 1 from public.pets p
        where p.id = pet_id and p.author_id = auth.uid()
      )
    )
  );

-- Pet alerts: author ONLY. Other alerts: author OR neighbor in same area.
drop policy if exists alerts_delete_resolved on public.alerts;
create policy alerts_delete_resolved
  on public.alerts
  for delete
  to authenticated
  using (public.can_resolve_alert(id));

-- -----------------------------------------------------------------------------
-- 6. Policies: alert_photos (metadata for uploaded photographs)
-- -----------------------------------------------------------------------------
drop policy if exists alert_photos_select_visible on public.alert_photos;
create policy alert_photos_select_visible
  on public.alert_photos
  for select
  to authenticated
  using (
    owner_id = auth.uid()
    or (alert_id is not null and public.can_view_alert(alert_id))
    or (pet_id is not null and public.can_view_pet(pet_id))
  );

drop policy if exists alert_photos_insert_owner on public.alert_photos;
create policy alert_photos_insert_owner
  on public.alert_photos
  for insert
  to authenticated
  with check (
    owner_id = auth.uid()
    and public.has_complete_profile()
    and (
      alert_id is null
      or exists (
        select 1 from public.alerts a
        where a.id = alert_id and a.author_id = auth.uid()
      )
    )
    and (
      pet_id is null
      or exists (
        select 1 from public.pets p
        where p.id = pet_id and p.author_id = auth.uid()
      )
    )
  );

drop policy if exists alert_photos_delete_owner_or_resolver on public.alert_photos;
create policy alert_photos_delete_owner_or_resolver
  on public.alert_photos
  for delete
  to authenticated
  using (
    owner_id = auth.uid()
    or (alert_id is not null and public.can_resolve_alert(alert_id))
  );

-- -----------------------------------------------------------------------------
-- 7. Policies: alert_votes
-- -----------------------------------------------------------------------------
drop policy if exists alert_votes_select_visible on public.alert_votes;
create policy alert_votes_select_visible
  on public.alert_votes
  for select
  to authenticated
  using (
    user_id = auth.uid()
    or public.can_view_alert(alert_id)
  );

drop policy if exists alert_votes_insert_visible on public.alert_votes;
create policy alert_votes_insert_visible
  on public.alert_votes
  for insert
  to authenticated
  with check (
    user_id = auth.uid()
    and public.can_view_alert(alert_id)
  );

drop policy if exists alert_votes_update_own on public.alert_votes;
create policy alert_votes_update_own
  on public.alert_votes
  for update
  to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

drop policy if exists alert_votes_delete_own on public.alert_votes;
create policy alert_votes_delete_own
  on public.alert_votes
  for delete
  to authenticated
  using (user_id = auth.uid());

-- -----------------------------------------------------------------------------
-- 8. Policies: neighbor_groups & chat_messages (area-scoped)
-- -----------------------------------------------------------------------------
drop policy if exists neighbor_groups_select_area on public.neighbor_groups;
create policy neighbor_groups_select_area
  on public.neighbor_groups
  for select
  to authenticated
  using (
    created_by = auth.uid()
    or public.is_in_user_area(location_geog, neighborhood)
  );

drop policy if exists neighbor_groups_insert_auth on public.neighbor_groups;
create policy neighbor_groups_insert_auth
  on public.neighbor_groups
  for insert
  to authenticated
  with check (
    created_by = auth.uid()
    and public.has_complete_profile()
  );

drop policy if exists chat_messages_select_area on public.chat_messages;
create policy chat_messages_select_area
  on public.chat_messages
  for select
  to authenticated
  using (
    sender_id = auth.uid()
    or exists (
      select 1
      from public.neighbor_groups g
      where g.id = group_id
        and (
          g.created_by = auth.uid()
          or public.is_in_user_area(g.location_geog, g.neighborhood)
        )
    )
  );

drop policy if exists chat_messages_insert_area on public.chat_messages;
create policy chat_messages_insert_area
  on public.chat_messages
  for insert
  to authenticated
  with check (
    sender_id = auth.uid()
    and public.has_complete_profile()
    and exists (
      select 1
      from public.neighbor_groups g
      where g.id = group_id
        and (
          g.created_by = auth.uid()
          or public.is_in_user_area(g.location_geog, g.neighborhood)
        )
    )
  );

drop policy if exists chat_messages_delete_own on public.chat_messages;
create policy chat_messages_delete_own
  on public.chat_messages
  for delete
  to authenticated
  using (sender_id = auth.uid());
