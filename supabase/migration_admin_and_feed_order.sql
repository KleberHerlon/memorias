-- ============================================================================
-- MEMÓRIAS — Migração: Acesso Admin (`is_admin`) e políticas de moderação
-- ----------------------------------------------------------------------------
-- Garante:
--   1. Coluna protegida `profiles.is_admin` (sem auto-promoção via API pública)
--   2. Função auxiliar `public.is_admin()`
--   3. Políticas RLS permitindo ao admin excluir relatos, camadas/comentários,
--      citações, solicitações de interação, contribuições "Quem sou eu" e fotos
-- ============================================================================

alter table public.profiles
  add column if not exists is_admin boolean not null default false;

create or replace function public.protect_profile_admin_flag()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if (select auth.uid()) is not null or current_user in ('anon', 'authenticated') then
    if tg_op = 'INSERT' then
      new.is_admin := false;
    elsif tg_op = 'UPDATE' then
      new.is_admin := coalesce(old.is_admin, false);
    end if;
  end if;
  return new;
end;
$$;

do $$
begin
  if not exists (
    select 1 from pg_trigger
    where tgname = 'protect_profile_admin_flag_trigger'
      and tgrelid = 'public.profiles'::regclass
  ) then
    create trigger protect_profile_admin_flag_trigger
      before insert or update on public.profiles
      for each row execute function public.protect_profile_admin_flag();
  end if;
end
$$;

update public.profiles
set is_admin = true
where id in (
  select id from auth.users where lower(email) = 'kleberherlon@gmail.com'
);

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(
    (select p.is_admin
     from public.profiles p
     where p.id = (select auth.uid())),
    false
  );
$$;

grant execute on function public.is_admin() to anon, authenticated;

do $$
begin
  if not exists (
    select 1 from pg_policies where schemaname = 'public' and tablename = 'stories' and policyname = 'stories: admin apaga qualquer relato'
  ) then
    create policy "stories: admin apaga qualquer relato"
      on public.stories for delete
      to authenticated
      using (public.is_admin());
  end if;

  if not exists (
    select 1 from pg_policies where schemaname = 'public' and tablename = 'story_layers' and policyname = 'layers: admin apaga qualquer camada'
  ) then
    create policy "layers: admin apaga qualquer camada"
      on public.story_layers for delete
      to authenticated
      using (public.is_admin());
  end if;

  if not exists (
    select 1 from pg_policies where schemaname = 'public' and tablename = 'story_citations' and policyname = 'citations: admin le citacoes'
  ) then
    create policy "citations: admin le citacoes"
      on public.story_citations for select
      to authenticated
      using (public.is_admin());
  end if;

  if not exists (
    select 1 from pg_policies where schemaname = 'public' and tablename = 'story_citations' and policyname = 'citations: admin apaga qualquer citacao'
  ) then
    create policy "citations: admin apaga qualquer citacao"
      on public.story_citations for delete
      to authenticated
      using (public.is_admin());
  end if;

  if not exists (
    select 1 from pg_policies where schemaname = 'public' and tablename = 'story_interaction_requests' and policyname = 'interaction_requests: admin le solicitacoes'
  ) then
    create policy "interaction_requests: admin le solicitacoes"
      on public.story_interaction_requests for select
      to authenticated
      using (public.is_admin());
  end if;

  if not exists (
    select 1 from pg_policies where schemaname = 'public' and tablename = 'story_interaction_requests' and policyname = 'interaction_requests: admin apaga qualquer solicitacao'
  ) then
    create policy "interaction_requests: admin apaga qualquer solicitacao"
      on public.story_interaction_requests for delete
      to authenticated
      using (public.is_admin());
  end if;

  if not exists (
    select 1 from pg_policies where schemaname = 'public' and tablename = 'who_contributions' and policyname = 'who_contributions: admin apaga qualquer contribuicao'
  ) then
    create policy "who_contributions: admin apaga qualquer contribuicao"
      on public.who_contributions for delete
      to authenticated
      using (public.is_admin());
  end if;

  if not exists (
    select 1 from pg_policies where schemaname = 'storage' and tablename = 'objects' and policyname = 'story_photos_admin_delete'
  ) then
    create policy "story_photos_admin_delete"
      on storage.objects for delete
      to authenticated
      using (
        bucket_id in ('story-photos-public', 'story-photos-private')
        and public.is_admin()
      );
  end if;
end
$$;
