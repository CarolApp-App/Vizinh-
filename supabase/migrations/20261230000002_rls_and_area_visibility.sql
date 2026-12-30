-- =============================================================================
-- Vizinhô · Migration 002: Row Level Security (Area Visibility + Author Rules)
--
-- Idempotent and non-destructive so it runs cleanly in Supabase SQL Editor.
-- Profile completion requires: primeiro nome + e-mail válido + telefone válido.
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
      and length(btrim(coalesce(nullif(p.first_name, ''), p.name))) >= 2
      and length(p.phone_digits) >= 10
      and coalesce(p.email, '') ~* '^[^\s@]+@[^\s@]+\.[^\s@]+$'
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
        -- Author ALWAYS sees their own alert until closed/deleted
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

revoke all on function public.has_complete_profile() from public, anon;
revoke all on function public.is_in_user_area(extensions.geography, text) from public, anon;
revoke all on function public.can_view_alert(uuid) from public, anon;
revoke all on function public.can_view_pet(uuid) from public, anon;
revoke all on function public.can_resolve_alert(uuid) from public, anon;

grant execute on function public.has_complete_profile() to authenticated;
grant execute on function public.is_in_user_area(extensions.geography, text) to authenticated;
grant execute on function public.can_view_alert(uuid) to authenticated;
grant execute on function public.can_view_pet(uuid) to authenticated;
grant execute on function public.can_resolve_alert(uuid) to authenticated;

-- -----------------------------------------------------------------------------
-- 2. Ensure RLS is Enabled on Every Application Table
-- -----------------------------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.pets enable row level security;
alter table public.alerts enable row level security;
alter table public.alert_photos enable row level security;
alter table public.alert_votes enable row level security;
alter table public.neighbor_groups enable row level security;
alter table public.chat_messages enable row level security;

-- -----------------------------------------------------------------------------
-- 3. Idempotent Policies
-- -----------------------------------------------------------------------------
do $$
begin
  -- profiles (own record or verified ADM only)
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'profiles' and policyname = 'profiles_select_own_or_admin'
  ) then
    create policy profiles_select_own_or_admin
      on public.profiles for select to authenticated
      using (id = auth.uid() or public.is_admin_user());
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'profiles' and policyname = 'profiles_insert_own'
  ) then
    create policy profiles_insert_own
      on public.profiles for insert to authenticated
      with check (id = auth.uid());
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'profiles' and policyname = 'profiles_update_own'
  ) then
    create policy profiles_update_own
      on public.profiles for update to authenticated
      using (id = auth.uid())
      with check (id = auth.uid());
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'profiles' and policyname = 'profiles_delete_own'
  ) then
    create policy profiles_delete_own
      on public.profiles for delete to authenticated
      using (id = auth.uid());
  end if;

  -- pets (author always sees + same-area neighbors; author-only delete)
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'pets' and policyname = 'pets_select_author_or_area'
  ) then
    create policy pets_select_author_or_area
      on public.pets for select to authenticated
      using (
        author_id = auth.uid()
        or public.is_in_user_area(location_geog, neighborhood)
      );
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'pets' and policyname = 'pets_insert_complete_profile'
  ) then
    create policy pets_insert_complete_profile
      on public.pets for insert to authenticated
      with check (
        author_id = auth.uid()
        and public.has_complete_profile()
      );
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'pets' and policyname = 'pets_update_author_only'
  ) then
    create policy pets_update_author_only
      on public.pets for update to authenticated
      using (author_id = auth.uid())
      with check (author_id = auth.uid());
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'pets' and policyname = 'pets_delete_author_only'
  ) then
    create policy pets_delete_author_only
      on public.pets for delete to authenticated
      using (author_id = auth.uid());
  end if;

  -- alerts (author always sees until closed + same-area neighbors)
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'alerts' and policyname = 'alerts_select_author_or_area'
  ) then
    create policy alerts_select_author_or_area
      on public.alerts for select to authenticated
      using (
        author_id = auth.uid()
        or (
          (expires_at is null or expires_at > now())
          and public.is_in_user_area(location_geog, neighborhood)
        )
      );
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'alerts' and policyname = 'alerts_insert_complete_profile'
  ) then
    create policy alerts_insert_complete_profile
      on public.alerts for insert to authenticated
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
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'alerts' and policyname = 'alerts_update_author_only'
  ) then
    create policy alerts_update_author_only
      on public.alerts for update to authenticated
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
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'alerts' and policyname = 'alerts_delete_resolved'
  ) then
    create policy alerts_delete_resolved
      on public.alerts for delete to authenticated
      using (public.can_resolve_alert(id));
  end if;

  -- alert_photos
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'alert_photos' and policyname = 'alert_photos_select_visible'
  ) then
    create policy alert_photos_select_visible
      on public.alert_photos for select to authenticated
      using (
        owner_id = auth.uid()
        or (alert_id is not null and public.can_view_alert(alert_id))
        or (pet_id is not null and public.can_view_pet(pet_id))
      );
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'alert_photos' and policyname = 'alert_photos_insert_owner'
  ) then
    create policy alert_photos_insert_owner
      on public.alert_photos for insert to authenticated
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
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'alert_photos' and policyname = 'alert_photos_delete_owner_or_resolver'
  ) then
    create policy alert_photos_delete_owner_or_resolver
      on public.alert_photos for delete to authenticated
      using (
        owner_id = auth.uid()
        or (alert_id is not null and public.can_resolve_alert(alert_id))
      );
  end if;

  -- alert_votes
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'alert_votes' and policyname = 'alert_votes_select_visible'
  ) then
    create policy alert_votes_select_visible
      on public.alert_votes for select to authenticated
      using (
        user_id = auth.uid()
        or public.can_view_alert(alert_id)
      );
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'alert_votes' and policyname = 'alert_votes_insert_visible'
  ) then
    create policy alert_votes_insert_visible
      on public.alert_votes for insert to authenticated
      with check (
        user_id = auth.uid()
        and public.can_view_alert(alert_id)
      );
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'alert_votes' and policyname = 'alert_votes_update_own'
  ) then
    create policy alert_votes_update_own
      on public.alert_votes for update to authenticated
      using (user_id = auth.uid())
      with check (user_id = auth.uid());
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'alert_votes' and policyname = 'alert_votes_delete_own'
  ) then
    create policy alert_votes_delete_own
      on public.alert_votes for delete to authenticated
      using (user_id = auth.uid());
  end if;

  -- neighbor_groups
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'neighbor_groups' and policyname = 'neighbor_groups_select_area'
  ) then
    create policy neighbor_groups_select_area
      on public.neighbor_groups for select to authenticated
      using (
        created_by = auth.uid()
        or public.is_in_user_area(location_geog, neighborhood)
      );
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'neighbor_groups' and policyname = 'neighbor_groups_insert_auth'
  ) then
    create policy neighbor_groups_insert_auth
      on public.neighbor_groups for insert to authenticated
      with check (
        created_by = auth.uid()
        and public.has_complete_profile()
      );
  end if;

  -- chat_messages
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'chat_messages' and policyname = 'chat_messages_select_area'
  ) then
    create policy chat_messages_select_area
      on public.chat_messages for select to authenticated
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
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'chat_messages' and policyname = 'chat_messages_insert_area'
  ) then
    create policy chat_messages_insert_area
      on public.chat_messages for insert to authenticated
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
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'chat_messages' and policyname = 'chat_messages_delete_own'
  ) then
    create policy chat_messages_delete_own
      on public.chat_messages for delete to authenticated
      using (sender_id = auth.uid());
  end if;
end $$;
