-- =============================================================================
-- Vizinhô · Migration 003: Supabase Storage Bucket & Policies for Photographs
--
-- Idempotent and non-destructive so it runs cleanly in Supabase SQL Editor.
-- Bucket: `vizinho-photos` (PRIVATE — enforces area + author visibility via
-- signed URLs and Storage RLS).
-- =============================================================================

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'vizinho-photos',
  'vizinho-photos',
  false, -- Private bucket: serve via supabase.storage.createSignedUrl()
  5242880, -- 5 MB
  array['image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do update
set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

-- Short-lived queue allowing an authorized neighbor who just resolved a
-- non-pet alert to remove its orphaned Storage object(s) cleanly.
create table if not exists public.pending_photo_deletions (
  storage_path text not null,
  allowed_user_id uuid not null references public.profiles (id) on delete cascade,
  expires_at timestamptz not null default (now() + interval '15 minutes'),
  primary key (storage_path, allowed_user_id)
);

alter table public.pending_photo_deletions enable row level security;

-- Helper: checks whether the current user may read a given storage object path
create or replace function public.can_view_storage_photo(p_object_name text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select
    (storage.foldername(p_object_name))[1] = auth.uid()::text
    or exists (
      select 1
      from public.alert_photos ap
      where ap.storage_path = p_object_name
        and (
          ap.owner_id = auth.uid()
          or (ap.alert_id is not null and public.can_view_alert(ap.alert_id))
          or (ap.pet_id is not null and public.can_view_pet(ap.pet_id))
        )
    )
    or exists (
      select 1
      from public.alerts a
      where a.photo_path = p_object_name
        and public.can_view_alert(a.id)
    )
    or exists (
      select 1
      from public.pets p
      where p.photo_path = p_object_name
        and public.can_view_pet(p.id)
    );
$$;

revoke all on function public.can_view_storage_photo(text) from public, anon;
grant execute on function public.can_view_storage_photo(text) to authenticated;

-- -----------------------------------------------------------------------------
-- Idempotent Policies
-- -----------------------------------------------------------------------------
do $$
begin
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'pending_photo_deletions'
      and policyname = 'pending_photo_deletions_select_own'
  ) then
    create policy pending_photo_deletions_select_own
      on public.pending_photo_deletions for select to authenticated
      using (allowed_user_id = auth.uid());
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'pending_photo_deletions'
      and policyname = 'pending_photo_deletions_delete_own'
  ) then
    create policy pending_photo_deletions_delete_own
      on public.pending_photo_deletions for delete to authenticated
      using (allowed_user_id = auth.uid());
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname = 'storage' and tablename = 'objects'
      and policyname = 'vizinho_photos_select'
  ) then
    create policy vizinho_photos_select
      on storage.objects for select to authenticated
      using (
        bucket_id = 'vizinho-photos'
        and public.can_view_storage_photo(name)
      );
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname = 'storage' and tablename = 'objects'
      and policyname = 'vizinho_photos_insert'
  ) then
    create policy vizinho_photos_insert
      on storage.objects for insert to authenticated
      with check (
        bucket_id = 'vizinho-photos'
        and public.has_complete_profile()
        and (storage.foldername(name))[1] = auth.uid()::text
        and (storage.foldername(name))[2] in ('alerts', 'pets')
        and lower(storage.extension(name)) in ('jpg', 'jpeg', 'png', 'webp')
      );
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname = 'storage' and tablename = 'objects'
      and policyname = 'vizinho_photos_update'
  ) then
    create policy vizinho_photos_update
      on storage.objects for update to authenticated
      using (
        bucket_id = 'vizinho-photos'
        and (storage.foldername(name))[1] = auth.uid()::text
      )
      with check (
        bucket_id = 'vizinho-photos'
        and (storage.foldername(name))[1] = auth.uid()::text
        and (storage.foldername(name))[2] in ('alerts', 'pets')
        and lower(storage.extension(name)) in ('jpg', 'jpeg', 'png', 'webp')
      );
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname = 'storage' and tablename = 'objects'
      and policyname = 'vizinho_photos_delete'
  ) then
    create policy vizinho_photos_delete
      on storage.objects for delete to authenticated
      using (
        bucket_id = 'vizinho-photos'
        and (
          (storage.foldername(name))[1] = auth.uid()::text
          or exists (
            select 1
            from public.alert_photos ap
            where ap.storage_path = name
              and ap.alert_id is not null
              and public.can_resolve_alert(ap.alert_id)
          )
          or exists (
            select 1
            from public.alerts a
            where a.photo_path = name
              and public.can_resolve_alert(a.id)
          )
          or exists (
            select 1
            from public.pending_photo_deletions d
            where d.storage_path = name
              and d.allowed_user_id = auth.uid()
              and d.expires_at > now()
          )
        )
      );
  end if;
end $$;
