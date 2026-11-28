-- ============================================================================
-- MEMÓRIAS — Migração: janela de citação
--   * convite com validade de 21 dias
--   * citações diretas só nos primeiros 9 dias após a publicação
--   * citações tardias vinculadas a uma Nota de Atualização (layer_id)
-- Idempotente: pode rodar quantas vezes quiser, sem erro e sem perder dados.
-- ============================================================================

-- 1) Vínculo opcional da citação a uma nota/camada (citações tardias)
alter table public.story_citations
  add column if not exists layer_id uuid references public.story_layers (id) on delete cascade;

create index if not exists citations_layer_idx on public.story_citations (layer_id);

-- 2) Expiração padrão do convite: 21 dias
alter table public.story_citations
  alter column expires_at set default (now() + interval '21 days');

-- 3) Funções auxiliares
create or replace function public.is_story_author(p_story uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.stories s
    where s.id = p_story
      and s.author_id = auth.uid()
  );
$$;

create or replace function public.can_cite_directly(p_story uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(
    (select (now() + interval '21 days') <= s.locked_at
     from public.stories s
     where s.id = p_story),
    false
  );
$$;

-- 4) Trigger de janela de citação (valida layer e bloqueia citação direta tardia)
create or replace function public.enforce_citation_window()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_layer_story uuid;
begin
  if tg_op = 'UPDATE'
     and old.story_id is not distinct from new.story_id
     and old.layer_id is not distinct from new.layer_id then
    return new;
  end if;

  if new.layer_id is not null then
    select story_id into v_layer_story
    from public.story_layers
    where id = new.layer_id;
    if v_layer_story is null or v_layer_story <> new.story_id then
      raise exception 'A nota/camada informada não pertence a este relato.';
    end if;
  elsif not public.can_cite_directly(new.story_id) then
    raise exception 'Novas citações diretas só são permitidas nos primeiros 9 dias após a publicação. Depois, cite em uma Nota de Atualização.';
  end if;

  return new;
end;
$$;

drop trigger if exists citation_window_trigger on public.story_citations;
create trigger citation_window_trigger
  before insert or update on public.story_citations
  for each row execute function public.enforce_citation_window();

-- 5) Políticas RLS de story_citations (split + janela de 9 dias)
drop policy if exists "citations: autor gerencia citacoes do proprio relato" on public.story_citations;
drop policy if exists "citations: autor le citacoes do proprio relato" on public.story_citations;
drop policy if exists "citations: autor insere citacao" on public.story_citations;
drop policy if exists "citations: autor atualiza citacao" on public.story_citations;
drop policy if exists "citations: autor apaga citacao" on public.story_citations;

create policy "citations: autor le citacoes do proprio relato"
  on public.story_citations for select
  using (public.is_story_author(story_citations.story_id));

create policy "citations: autor insere citacao"
  on public.story_citations for insert
  with check (
    public.is_story_author(story_citations.story_id)
    and (
      story_citations.layer_id is not null
      or public.can_cite_directly(story_citations.story_id)
    )
  );

create policy "citations: autor atualiza citacao"
  on public.story_citations for update
  using (public.is_story_author(story_citations.story_id))
  with check (public.is_story_author(story_citations.story_id));

create policy "citations: autor apaga citacao"
  on public.story_citations for delete
  using (public.is_story_author(story_citations.story_id));

-- 6) Recria a view mascarada incluindo layer_id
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
  c.note_to_author,
  c.counterpart_profile_id,
  c.created_at,
  case
    when c.status = 'approved' then c.name
    when exists (
      select 1 from public.stories s
      where s.id = c.story_id and s.author_id = auth.uid()
    ) then c.name
    else c.anonymized_label
  end as display_name
from public.story_citations c
where public.can_read_story((select s from public.stories s where s.id = c.story_id));

grant select on public.story_citations_view to anon, authenticated;

-- 7) (Opcional) Estende convites pendentes já existentes para 21 dias a partir
--    de agora. Descomente se quiser atualizar os convites em aberto:
-- update public.story_citations
--   set expires_at = now() + interval '21 days'
--   where status = 'pending';
