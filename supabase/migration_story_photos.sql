-- Fotos em memórias (Storage público e particular + coluna na tabela stories)
-- Aplicado em produção via Supabase MCP (`add_story_photos_and_storage`)

alter table public.stories
  add column if not exists photo_bucket text
    check (photo_bucket in ('story-photos-public', 'story-photos-private')),
  add column if not exists photo_path text,
  add column if not exists photo_visibility text not null default 'story'
    check (photo_visibility in ('story', 'author_cited')),
  add column if not exists photo_caption text not null default ''
    check (char_length(photo_caption) <= 280);

create or replace function public.enforce_story_lock()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if old.locked_at <= now()
     and (new.body is distinct from old.body
          or new.title is distinct from old.title
          or (old.photo_path is not null and (
                new.photo_path is distinct from old.photo_path
                or new.photo_caption is distinct from old.photo_caption
              ))) then
    raise exception 'Texto original congelado: o relato é imutável após 30 dias.';
  end if;

  new.updated_at = now();
  return new;
end;
$$;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('story-photos-public', 'story-photos-public', true, 2097152, array['image/webp', 'image/jpeg', 'image/png']),
  ('story-photos-private', 'story-photos-private', false, 2097152, array['image/webp', 'image/jpeg', 'image/png'])
on conflict (id) do update
set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

create or replace function public.can_read_private_story_photo(
  p_bucket text,
  p_name text
)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select
    (select auth.uid()) is not null
    and (
      (storage.foldername(p_name))[1] = (select auth.uid())::text
      or exists (
        select 1
        from public.stories s
        where s.photo_bucket = p_bucket
          and s.photo_path = p_name
          and (
            (
              s.photo_visibility = 'author_cited'
              and (
                s.author_id = (select auth.uid())
                or public.is_approved_counterpart(s.id)
              )
            )
            or (
              s.photo_visibility = 'story'
              and public.can_read_story(s)
            )
          )
      )
    );
$$;

grant execute on function public.can_read_private_story_photo(text, text) to authenticated;

create policy "story_photos_public_select"
on storage.objects
for select
to anon, authenticated
using (bucket_id = 'story-photos-public');

create policy "story_photos_private_select"
on storage.objects
for select
to authenticated
using (
  bucket_id = 'story-photos-private'
  and public.can_read_private_story_photo(bucket_id, name)
);

create policy "story_photos_owner_insert"
on storage.objects
for insert
to authenticated
with check (
  bucket_id in ('story-photos-public', 'story-photos-private')
  and (storage.foldername(name))[1] = (select auth.uid())::text
);

create policy "story_photos_owner_update"
on storage.objects
for update
to authenticated
using (
  bucket_id in ('story-photos-public', 'story-photos-private')
  and (storage.foldername(name))[1] = (select auth.uid())::text
)
with check (
  bucket_id in ('story-photos-public', 'story-photos-private')
  and (storage.foldername(name))[1] = (select auth.uid())::text
);

create policy "story_photos_owner_delete"
on storage.objects
for delete
to authenticated
using (
  bucket_id in ('story-photos-public', 'story-photos-private')
  and (storage.foldername(name))[1] = (select auth.uid())::text
);
