-- ============================================================================
-- MEMÓRIAS — Migração: correção geral de RLS, views, RPCs e permissões
-- ----------------------------------------------------------------------------
-- 1. Corrige o INSERT de story_layers (erro "new row violates row-level
--    security policy for table story_layers") usando security definer helpers.
-- 2. Torna is_trusted_heir resiliente caso o e-mail não venha no top-level JWT.
-- 3. Protege note_to_author na story_citations_view para exibir apenas ao autor.
-- 4. Permite reabrir link de convite já aprovado sem erro de "expirado".
-- 5. Garante grants de execução nas RPCs e funções auxiliares.
--
-- Idempotente: pode rodar quantas vezes quiser, sem erro e sem perder dados.
-- ============================================================================

-- 1) Funções auxiliares (security definer)
create or replace function public.is_story_author(p_story uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.stories s
    where s.id = p_story
      and s.author_id = auth.uid()
  );
$$;

create or replace function public.is_approved_counterpart(story uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.story_citations c
    where c.story_id = story
      and c.counterpart_profile_id = auth.uid()
      and c.status = 'approved'
  );
$$;

create or replace function public.is_trusted_heir(author uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.heirs h
    where h.author_id = author
      and lower(h.email) = lower(coalesce(
        auth.jwt() ->> 'email',
        (select u.email from auth.users u where u.id = auth.uid()),
        ''
      ))
  );
$$;

-- 2) Policies de INSERT em story_layers
drop policy if exists "layers: autor adiciona nota propria" on public.story_layers;
create policy "layers: autor adiciona nota propria"
  on public.story_layers for insert
  with check (
    author_id = auth.uid()
    and layer_type = 'author_note'
    and public.is_story_author(story_layers.story_id)
  );

drop policy if exists "layers: contraparte aprovada adiciona complemento" on public.story_layers;
create policy "layers: contraparte aprovada adiciona complemento"
  on public.story_layers for insert
  with check (
    author_id = auth.uid()
    and layer_type = 'counterpart_complement'
    and public.is_approved_counterpart(story_layers.story_id)
  );

-- 3) View mascarada protege note_to_author (visível apenas para o autor)
drop view if exists public.story_citations_view;
create or replace view public.story_citations_view as
select
  c.id,
  c.story_id,
  c.layer_id,
  c.is_deceased,
  c.contact_channel,
  c.decline_action,
  c.no_contact_available,
  c.status,
  case
    when c.status = 'pending' and c.expires_at <= now() then 'expired_anonymized'
    else c.status
  end as effective_status,
  c.invited_at,
  c.expires_at,
  c.responded_at,
  case
    when public.is_story_author(c.story_id) then c.note_to_author
    else null
  end as note_to_author,
  c.counterpart_profile_id,
  c.created_at,
  case
    when c.status = 'approved' then c.name
    when public.is_story_author(c.story_id) then c.name
    else c.anonymized_label
  end as display_name
from public.story_citations c
where public.can_read_story((select s from public.stories s where s.id = c.story_id));

grant select on public.story_citations_view to anon, authenticated;

-- 4) Contexto do convite permite reabrir links já aprovados amigavelmente
create or replace function public.get_invite_context(p_token text)
returns table (
  citation_id        uuid,
  story_id           uuid,
  story_title        text,
  story_body         text,
  story_category     text,
  story_era          text,
  story_visibility   text,
  author_name        text,
  citation_name      text,
  citation_is_deceased boolean,
  citation_status    text,
  citation_expires_at timestamptz,
  citation_decline_action text
)
language sql
stable
security definer
set search_path = public
as $$
  select
    c.id,
    s.id,
    s.title,
    s.body,
    s.category,
    s.era,
    s.visibility,
    p.display_name,
    c.name,
    c.is_deceased,
    c.status,
    c.expires_at,
    c.decline_action
  from public.story_citations c
  join public.stories s on s.id = c.story_id
  join public.profiles p on p.id = s.author_id
  where c.invite_token = p_token
    and ((c.status = 'pending' and c.expires_at > now()) or c.status = 'approved');
$$;

-- 5) Grants de execução
grant execute on function public.get_invite_context(text) to anon, authenticated;
grant execute on function public.respond_to_invite(text, text, text) to anon, authenticated;
grant execute on function public.is_story_author(uuid) to authenticated;
grant execute on function public.can_cite_directly(uuid) to authenticated;
grant execute on function public.is_trusted_heir(uuid) to authenticated;
grant execute on function public.is_approved_counterpart(uuid) to authenticated;
grant execute on function public.is_legacy_released(uuid) to authenticated;
grant execute on function public.can_read_story(public.stories) to anon, authenticated;

do $$
begin
  if to_regprocedure('public.get_who_invite_context(text)') is not null then
    execute 'grant execute on function public.get_who_invite_context(text) to anon, authenticated';
  end if;
  if to_regprocedure('public.submit_who_contribution(text, text, text, text, text)') is not null then
    execute 'grant execute on function public.submit_who_contribution(text, text, text, text, text) to anon, authenticated';
  end if;
end $$;
