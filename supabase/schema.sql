-- ============================================================================
-- MEMÓRIAS — Schema Supabase (PostgreSQL + Row Level Security)
-- ----------------------------------------------------------------------------
-- Acervo digital herdável de histórias de vida.
-- Regras principais:
--   * Congelamento do relato após 30 dias de published_at (texto original imutável)
--   * Convites a citados com expiração automática em 21 dias
--   * 4 níveis de visibilidade: public | family_cited | private | legacy_vault
--   * Herdeiros de confiança + "Passar o bastão"
-- ----------------------------------------------------------------------------
-- Execute este arquivo integralmente no SQL Editor do Supabase.
-- ============================================================================

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------------
-- TIPOS (usamos CHECK constraints para manter flexibilidade de migração)
-- ---------------------------------------------------------------------------

-- ---------------------------------------------------------------------------
-- 1. profiles — perfil de cada autor (ligado ao auth.users)
-- ---------------------------------------------------------------------------
create table if not exists public.profiles (
  id                  uuid primary key references auth.users (id) on delete cascade,
  display_name        text not null default '',
  avatar_url          text,
  bio                 text,
  whatsapp            text,
  email_notifications boolean not null default true,
  pass_the_baton      boolean not null default false,
  is_admin            boolean not null default false,
  last_active_at      timestamptz,
  created_at          timestamptz not null default now()
);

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

drop trigger if exists protect_profile_admin_flag_trigger on public.profiles;
create trigger protect_profile_admin_flag_trigger
  before insert or update on public.profiles
  for each row execute function public.protect_profile_admin_flag();

-- Cria o perfil automaticamente a cada novo usuário.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, display_name)
  values (new.id, coalesce(new.raw_user_meta_data ->> 'display_name', ''))
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------------
-- 2. heirs — herdeiros de confiança (nome + e-mail)
-- ---------------------------------------------------------------------------
create table if not exists public.heirs (
  id         uuid primary key default gen_random_uuid(),
  author_id  uuid not null references public.profiles (id) on delete cascade,
  name       text not null,
  email      text not null,
  created_at timestamptz not null default now()
);

create index if not exists heirs_author_idx on public.heirs (author_id);

-- ---------------------------------------------------------------------------
-- 3. stories — relatos (o núcleo do acervo)
-- ---------------------------------------------------------------------------
create table if not exists public.stories (
  id           uuid primary key default gen_random_uuid(),
  author_id    uuid not null references public.profiles (id) on delete cascade,
  title        text not null,
  body         text not null check (char_length(body) <= 15000),
  category     text not null check (category in (
                 'raizes_familia',
                 'trabalho_oficio',
                 'viradas_vida',
                 'amizades_encontros',
                 'reflexoes_cartas',
                 'outro_cotidiano'
               )),
  era          text not null default '',
  visibility   text not null default 'public' check (visibility in (
                 'public',
                 'family_cited',
                 'private',
                 'legacy_vault'
               )),
  photo_bucket     text check (photo_bucket in ('story-photos-public', 'story-photos-private')),
  photo_path       text,
  photo_visibility text not null default 'story' check (photo_visibility in ('story', 'author_cited')),
  photo_caption    text not null default '' check (char_length(photo_caption) <= 280),
  published_at timestamptz not null default now(),
  locked_at    timestamptz not null default (now() + interval '30 days'),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

create index if not exists stories_author_idx on public.stories (author_id);
create index if not exists stories_published_idx on public.stories (published_at desc);

-- ---------------------------------------------------------------------------
-- 4. story_citations — pessoas citadas + fluxo de convite/aprovação (21 dias)
-- ---------------------------------------------------------------------------
create table if not exists public.story_citations (
  id                      uuid primary key default gen_random_uuid(),
  story_id                uuid not null references public.stories (id) on delete cascade,
  name                    text not null,
  anonymized_label        text not null,
  is_deceased             boolean not null default false,
  contact_name            text,
  contact_email           text,
  contact_whatsapp        text,
  contact_channel         text not null default 'whatsapp' check (contact_channel in (
                            'whatsapp', 'email', 'copy'
                          )),
  decline_action          text not null default 'anonymize' check (decline_action in (
                            'anonymize', 'return_for_review'
                          )),
  no_contact_available    boolean not null default false,
  status                  text not null default 'pending' check (status in (
                            'pending',
                            'approved',
                            'declined',
                            'expired_anonymized',
                            'anonymized'
                          )),
  invite_token            text unique not null default (encode(gen_random_bytes(24), 'hex')),
  invited_at              timestamptz not null default now(),
  expires_at              timestamptz not null default (now() + interval '21 days'),
  responded_at            timestamptz,
  note_to_author          text,
  counterpart_profile_id  uuid references public.profiles (id) on delete set null,
  created_at              timestamptz not null default now()
);

create index if not exists citations_story_idx on public.story_citations (story_id);
create index if not exists citations_token_idx on public.story_citations (invite_token);

-- ---------------------------------------------------------------------------
-- 5. story_layers — camadas: notas do autor + complementos da contraparte
-- ---------------------------------------------------------------------------
create table if not exists public.story_layers (
  id          uuid primary key default gen_random_uuid(),
  story_id    uuid not null references public.stories (id) on delete cascade,
  author_id   uuid not null references public.profiles (id) on delete cascade,
  citation_id uuid references public.story_citations (id) on delete set null,
  layer_type  text not null check (layer_type in (
                'author_note',
                'counterpart_complement',
                'reader_comment'
              )),
  body        text not null check (char_length(body) <= 15000),
  created_at  timestamptz not null default now()
);

create index if not exists layers_story_idx on public.story_layers (story_id);

-- Vínculo opcional da citação a uma nota/camada (citações tardias em Notas de
-- Atualização). Referencia story_layers, por isso é adicionado via ALTER após
-- a criação da tabela de camadas (dependência circular story_layers<->citations).
alter table public.story_citations
  add column if not exists layer_id uuid references public.story_layers (id) on delete cascade;

create index if not exists citations_layer_idx on public.story_citations (layer_id);

-- ===========================================================================
-- FUNÇÕES AUXILIARES DE ACESSO (security definer)
-- ===========================================================================

-- O usuário atual é o autor do relato?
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

-- Ainda é permitido adicionar citações DIRETAS ao relato original?
-- Somente enquanto now() + 21 dias <= locked_at (ou seja, nos primeiros 9 dias
-- após a publicação — os 30 dias de congelamento menos os 21 dias de convite).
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

-- Herdeiro de confiança: e-mail do usuário logado bate com algum herdeiro.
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

-- Contraparte aprovada de um relato.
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

-- Cofre de legado liberado? (Passar o bastão manualmente)
-- OBS.: a regra de "12 meses de inatividade com confirmação do herdeiro"
-- exige um job agendado; por ora liberamos apenas via pass_the_baton.
create or replace function public.is_legacy_released(author uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.profiles p
    where p.id = author
      and p.pass_the_baton = true
  );
$$;

-- Pode o usuário atual LER um relato? (regra central de acesso)
create or replace function public.can_read_story(s public.stories)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select
    s.author_id = (select auth.uid())
    or s.visibility = 'public'
    or (s.visibility = 'family_cited'
        and (public.is_approved_counterpart(s.id) or public.is_trusted_heir(s.author_id)))
    or (s.visibility = 'legacy_vault'
        and public.is_trusted_heir(s.author_id)
        and public.is_legacy_released(s.author_id));
$$;

-- ===========================================================================
-- ROW LEVEL SECURITY
-- ===========================================================================

alter table public.profiles enable row level security;
alter table public.heirs enable row level security;
alter table public.stories enable row level security;
alter table public.story_citations enable row level security;
alter table public.story_layers enable row level security;

-- ---------------- profiles ----------------
create policy "profiles: qualquer um pode ler"
  on public.profiles for select using (true);

create policy "profiles: usuario atualiza o proprio"
  on public.profiles for update
  using (auth.uid() = id)
  with check (auth.uid() = id);

create policy "profiles: usuario insere o proprio"
  on public.profiles for insert
  with check (auth.uid() = id);

-- ---------------- heirs ----------------
create policy "heirs: autor gerencia seus herdeiros"
  on public.heirs for all
  using (author_id = auth.uid())
  with check (author_id = auth.uid());

-- ---------------- stories ----------------
create policy "stories: leitura conforme regra de acesso"
  on public.stories for select
  using (public.can_read_story(stories));

create policy "stories: autor cria relato"
  on public.stories for insert
  with check (author_id = auth.uid());

create policy "stories: autor atualiza relato"
  on public.stories for update
  using (author_id = auth.uid())
  with check (author_id = auth.uid());

create policy "stories: autor apaga relato"
  on public.stories for delete
  using (author_id = auth.uid());

-- ---------------- story_citations ----------------
-- Somente o AUTOR do relato lê/gerencia a tabela base (contém invite_token e
-- nome real). Demais leitores usam a VIEW mascarada story_citations_view.
-- A inserção de citações DIRETAS (sem layer_id) é permitida apenas nos
-- primeiros 9 dias (enquanto resta >= 21 dias para o congelamento).
drop policy if exists "citations: autor gerencia citacoes do proprio relato" on public.story_citations;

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

-- ---------------- story_layers ----------------
create policy "layers: leitura espelha visibilidade do relato"
  on public.story_layers for select
  using (
    exists (
      select 1 from public.stories s
      where s.id = story_layers.story_id
    )
  );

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

create policy "layers: autor apaga a propria camada"
  on public.story_layers for delete
  using (author_id = auth.uid());

-- ===========================================================================
-- CONGELAMENTO DOS 30 DIAS (trigger impede editar texto após o prazo)
-- ===========================================================================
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

drop trigger if exists story_lock_trigger on public.stories;
create trigger story_lock_trigger
  before update on public.stories
  for each row execute function public.enforce_story_lock();

-- ===========================================================================
-- JANELA DE CITAÇÃO — citações diretas só nos primeiros 9 dias; depois, via
-- Nota de Atualização (story_layers) com layer_id e janela própria de 21 dias.
-- ===========================================================================
create or replace function public.enforce_citation_window()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_layer_story uuid;
begin
  -- Em atualizações que não mudam story_id/layer_id (ex.: resposta ao convite),
  -- não há o que validar.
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

-- ===========================================================================
-- VIEW PÚBLICA MASCARADA — exibe citados sem vazar nome pendente nem token
-- ===========================================================================
-- Leitura permitida apenas quando o relato é legível (can_read_story).
-- `display_name` mostra o nome real apenas se APROVADO ou para o próprio autor;
-- nos demais casos mostra o texto anônimo. O invite_token NÃO é exposto.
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

-- ===========================================================================
-- RPC — FLUXO DE CONVITE (contraparte lê e responde via link público)
-- ===========================================================================

-- Contexto de leitura para a página /convite/:token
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

-- Resposta da contraparte: approve | decline | request_adjust
create or replace function public.respond_to_invite(
  p_token text,
  p_action text,
  p_note text default null
)
returns public.story_citations
language plpgsql
security definer
set search_path = public
as $$
declare
  c             public.story_citations;
  v_story_title text;
  v_author_id   uuid;
  v_visibility  text;
  v_uid         uuid;
  v_actor_name  text;
  v_req         record;
  v_other_cp    uuid;
begin
  select * into c
  from public.story_citations
  where invite_token = p_token
    and status = 'pending'
    and expires_at > now()
  for update;

  if not found then
    raise exception 'Convite não encontrado ou expirado.';
  end if;

  select s.title, s.author_id, s.visibility
    into v_story_title, v_author_id, v_visibility
  from public.stories s
  where s.id = c.story_id;

  v_uid := (select auth.uid());

  if p_action = 'approve' then
    if v_uid is null then
      raise exception 'É necessário entrar para aprovar.';
    end if;

    update public.story_citations
    set status = 'approved',
        responded_at = now(),
        counterpart_profile_id = v_uid
    where id = c.id
    returning * into c;

    select coalesce(nullif(p.display_name, ''), c.name)
      into v_actor_name
    from public.profiles p
    where p.id = v_uid;

    if v_author_id is not null and v_author_id <> v_uid then
      insert into public.notifications (user_id, actor_id, type, title, body, link, story_id)
      values (
        v_author_id,
        v_uid,
        'citation_approved',
        coalesce(v_actor_name, c.name) || ' aprovou a citação em "' || v_story_title || '"',
        'O nome agora aparece no relato.',
        '/relato/' || c.story_id::text,
        c.story_id
      );
    end if;

    if v_visibility not in ('private', 'legacy_vault') then
      for v_other_cp in
        select distinct c2.counterpart_profile_id
        from public.story_citations c2
        where c2.story_id = c.story_id
          and c2.id <> c.id
          and c2.status = 'approved'
          and c2.counterpart_profile_id is not null
          and c2.counterpart_profile_id <> v_uid
          and (v_author_id is null or c2.counterpart_profile_id <> v_author_id)
      loop
        insert into public.notifications (user_id, actor_id, type, title, body, link, story_id)
        values (
          v_other_cp,
          v_uid,
          'citation_approved',
          coalesce(v_actor_name, c.name) || ' aprovou a citação em "' || v_story_title || '"',
          'O nome agora aparece no relato.',
          '/relato/' || c.story_id::text,
          c.story_id
        );
      end loop;
    end if;

    for v_req in
      select r.id, r.requester_id, coalesce(nullif(p.display_name, ''), 'Alguém') as requester_name
      from public.story_interaction_requests r
      left join public.profiles p on p.id = r.requester_id
      where r.story_id = c.story_id
        and r.status = 'pending'
        and r.requester_id <> v_uid
    loop
      insert into public.story_interaction_approvals (request_id, approver_id, role, decision)
      values (v_req.id, v_uid, 'counterpart', 'pending')
      on conflict (request_id, approver_id) do nothing;

      if found then
        insert into public.notifications (user_id, actor_id, type, title, body, link, story_id)
        values (
          v_uid,
          v_req.requester_id,
          'interaction_request',
          v_req.requester_name || ' pediu para comentar em "' || v_story_title || '"',
          'Sua aceitação também é necessária para liberar a interação.',
          '/relato/' || c.story_id::text,
          c.story_id
        );
      end if;
    end loop;

  elsif p_action = 'decline' then
    update public.story_citations
    set status = 'declined',
        responded_at = now()
    where id = c.id
    returning * into c;

    if v_author_id is not null and v_author_id is distinct from v_uid then
      insert into public.notifications (user_id, actor_id, type, title, body, link, story_id)
      values (
        v_author_id,
        v_uid,
        'citation_declined',
        c.name || ' recusou a citação em "' || v_story_title || '"',
        case
          when c.decline_action = 'return_for_review' then 'O relato aguarda sua revisão.'
          else 'O nome permanece anonimizado no texto.'
        end,
        '/relato/' || c.story_id::text,
        c.story_id
      );
    end if;

  elsif p_action = 'request_adjust' then
    update public.story_citations
    set note_to_author = coalesce(p_note, note_to_author),
        responded_at = now()
    where id = c.id
    returning * into c;

    if v_author_id is not null and v_author_id is distinct from v_uid then
      insert into public.notifications (user_id, actor_id, type, title, body, link, story_id)
      values (
        v_author_id,
        v_uid,
        'citation_adjust_requested',
        c.name || ' pediu um ajuste em "' || v_story_title || '"',
        left(coalesce(p_note, ''), 200),
        '/relato/' || c.story_id::text,
        c.story_id
      );
    end if;

  else
    raise exception 'Ação inválida.';
  end if;

  return c;
end;
$$;

grant execute on function public.get_invite_context(text) to anon, authenticated;
grant execute on function public.respond_to_invite(text, text, text) to anon, authenticated;
grant execute on function public.is_story_author(uuid) to authenticated;
grant execute on function public.can_cite_directly(uuid) to authenticated;
grant execute on function public.is_trusted_heir(uuid) to authenticated;
grant execute on function public.is_approved_counterpart(uuid) to authenticated;
grant execute on function public.is_legacy_released(uuid) to authenticated;
grant execute on function public.can_read_story(public.stories) to anon, authenticated;

-- ===========================================================================
-- GRANTS — expõe as tabelas ao Data API (RLS continua filtrando as linhas)
-- ===========================================================================
grant usage on schema public to anon, authenticated;

grant select on public.profiles to anon, authenticated;
grant insert, update on public.profiles to authenticated;

grant select, insert, update, delete on public.heirs to authenticated;

grant select on public.stories to anon, authenticated;
grant insert, update, delete on public.stories to authenticated;

grant select, insert, update, delete on public.story_citations to authenticated;

grant select on public.story_layers to anon, authenticated;
grant insert, delete on public.story_layers to authenticated;

-- ===========================================================================
-- 6. "QUEM SOU EU" — convites para terceiros escreverem memórias sobre o autor
-- ===========================================================================
create table if not exists public.who_invites (
  id           uuid primary key default gen_random_uuid(),
  owner_id     uuid not null references public.profiles (id) on delete cascade,
  guest_name   text,
  guest_email  text,
  channel      text not null default 'whatsapp'
               check (channel in ('whatsapp', 'email', 'copy', 'social')),
  tone         text not null default 'affective'
               check (tone in ('affective', 'story', 'direct')),
  message      text not null default '',
  invite_token text unique not null default (encode(gen_random_bytes(24), 'hex')),
  status       text not null default 'pending'
               check (status in ('pending', 'submitted', 'expired')),
  created_at   timestamptz not null default now(),
  expires_at   timestamptz not null default (now() + interval '21 days'),
  responded_at timestamptz
);

create index if not exists who_invites_owner_idx on public.who_invites (owner_id);
create index if not exists who_invites_token_idx on public.who_invites (invite_token);

create table if not exists public.who_contributions (
  id           uuid primary key default gen_random_uuid(),
  invite_id    uuid not null references public.who_invites (id) on delete cascade,
  owner_id     uuid not null references public.profiles (id) on delete cascade,
  guest_name   text,
  relationship text,
  context_note text,
  body         text not null check (char_length(body) <= 15000),
  status       text not null default 'pending'
               check (status in ('pending', 'approved', 'archived')),
  created_at   timestamptz not null default now()
);

create index if not exists who_contributions_owner_idx on public.who_contributions (owner_id);
create index if not exists who_contributions_invite_idx on public.who_contributions (invite_id);

create or replace function public.is_who_invite_owner(p_invite uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.who_invites w
    where w.id = p_invite and w.owner_id = auth.uid()
  );
$$;

create or replace function public.validate_who_token(p_token text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.who_invites w
    where w.invite_token = p_token
      and w.status <> 'expired'
      and w.expires_at > now()
  );
$$;

alter table public.who_invites enable row level security;
alter table public.who_contributions enable row level security;

create policy "who_invites: dono gerencia seus convites"
  on public.who_invites for all
  using (owner_id = auth.uid())
  with check (owner_id = auth.uid());

create policy "who_contributions: leitura de aprovados ou do dono"
  on public.who_contributions for select
  using (owner_id = auth.uid() or status = 'approved');

create policy "who_contributions: dono faz curadoria"
  on public.who_contributions for update
  using (owner_id = auth.uid())
  with check (owner_id = auth.uid());

create policy "who_contributions: dono apaga"
  on public.who_contributions for delete
  using (owner_id = auth.uid());

create or replace function public.get_who_invite_context(p_token text)
returns table (
  invite_id  uuid,
  owner_name text,
  guest_name text,
  tone       text,
  message    text,
  expires_at timestamptz
)
language sql
stable
security definer
set search_path = public
as $$
  select
    w.id,
    p.display_name,
    w.guest_name,
    w.tone,
    w.message,
    w.expires_at
  from public.who_invites w
  join public.profiles p on p.id = w.owner_id
  where w.invite_token = p_token
    and w.status <> 'expired'
    and w.expires_at > now();
$$;

create or replace function public.submit_who_contribution(
  p_token        text,
  p_body         text,
  p_guest_name   text default null,
  p_relationship text default null,
  p_context_note text default null
)
returns public.who_contributions
language plpgsql
security definer
set search_path = public
as $$
declare
  v_invite  public.who_invites;
  v_contrib public.who_contributions;
begin
  if p_body is null or btrim(p_body) = '' then
    raise exception 'Escreva a sua memória antes de enviar.';
  end if;

  select * into v_invite
  from public.who_invites
  where invite_token = p_token
    and status <> 'expired'
    and expires_at > now()
  for update;

  if not found then
    raise exception 'Convite não encontrado ou expirado.';
  end if;

  insert into public.who_contributions (
    invite_id, owner_id, guest_name, body, relationship, context_note
  )
  values (
    v_invite.id,
    v_invite.owner_id,
    coalesce(nullif(btrim(p_guest_name), ''), v_invite.guest_name),
    btrim(p_body),
    nullif(btrim(p_relationship), ''),
    nullif(btrim(p_context_note), '')
  )
  returning * into v_contrib;

  update public.who_invites
  set status = 'pending', responded_at = now()
  where id = v_invite.id;

  insert into public.notifications (user_id, actor_id, type, title, body, link)
  values (
    v_invite.owner_id,
    null,
    'who_contribution',
    coalesce(nullif(v_contrib.guest_name, ''), 'Alguém') || ' escreveu uma memória sobre você',
    left(v_contrib.body, 200),
    '/quem-sou-eu'
  );

  return v_contrib;
end;
$$;

grant execute on function public.validate_who_token(text) to anon, authenticated;
grant execute on function public.get_who_invite_context(text) to anon, authenticated;
grant execute on function public.submit_who_contribution(text, text, text, text, text) to anon, authenticated;

-- ---------------------------------------------------------------------------
-- Fotos em memórias (Storage público e particular)
-- ---------------------------------------------------------------------------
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
          and public.can_read_story(s)
          and (
            s.photo_visibility = 'story'
            or (
              s.photo_visibility = 'author_cited'
              and (
                s.author_id = (select auth.uid())
                or public.is_approved_counterpart(s.id)
              )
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


grant select, insert, update, delete on public.who_invites to authenticated;
grant select on public.who_contributions to anon, authenticated;
grant update, delete on public.who_contributions to authenticated;

-- ===========================================================================
-- 7. INTERAÇÕES DE TERCEIROS (solicitação + aceitação das partes) e NOTIFICAÇÕES
-- ===========================================================================
create table if not exists public.story_interaction_requests (
  id           uuid primary key default gen_random_uuid(),
  story_id     uuid not null references public.stories (id) on delete cascade,
  requester_id uuid not null references public.profiles (id) on delete cascade,
  message      text not null default '' check (char_length(message) <= 600),
  status       text not null default 'pending' check (status in ('pending', 'approved', 'declined')),
  created_at   timestamptz not null default now(),
  resolved_at  timestamptz,
  unique (story_id, requester_id)
);

create index if not exists interaction_requests_story_idx
  on public.story_interaction_requests (story_id);
create index if not exists interaction_requests_requester_idx
  on public.story_interaction_requests (requester_id);

create table if not exists public.story_interaction_approvals (
  id          uuid primary key default gen_random_uuid(),
  request_id  uuid not null references public.story_interaction_requests (id) on delete cascade,
  approver_id uuid not null references public.profiles (id) on delete cascade,
  role        text not null check (role in ('author', 'counterpart')),
  decision    text not null default 'pending' check (decision in ('pending', 'approved', 'declined')),
  decided_at  timestamptz,
  created_at  timestamptz not null default now(),
  unique (request_id, approver_id)
);

create index if not exists interaction_approvals_request_idx
  on public.story_interaction_approvals (request_id);
create index if not exists interaction_approvals_approver_idx
  on public.story_interaction_approvals (approver_id);

create or replace function public.is_approved_commenter(p_story uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.story_interaction_requests r
    where r.story_id = p_story
      and r.requester_id = (select auth.uid())
      and r.status = 'approved'
  );
$$;

create or replace function public.is_interaction_approver(p_request_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.story_interaction_approvals a
    where a.request_id = p_request_id
      and a.approver_id = (select auth.uid())
  );
$$;

create or replace function public.can_view_interaction_request(p_request_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.story_interaction_requests r
    where r.id = p_request_id
      and (
        r.requester_id = (select auth.uid())
        or public.is_story_author(r.story_id)
        or public.is_interaction_approver(r.id)
      )
  );
$$;

alter table public.story_interaction_requests enable row level security;
alter table public.story_interaction_approvals enable row level security;

create policy "interaction_requests: leitura pelas partes ou solicitante"
  on public.story_interaction_requests for select
  to authenticated
  using (
    requester_id = (select auth.uid())
    or public.is_story_author(story_id)
    or public.is_interaction_approver(id)
  );

create policy "interaction_requests: solicitante cancela ou autor remove"
  on public.story_interaction_requests for delete
  to authenticated
  using (
    (requester_id = (select auth.uid()) and status = 'pending')
    or public.is_story_author(story_id)
  );

create policy "interaction_approvals: leitura pelos envolvidos"
  on public.story_interaction_approvals for select
  to authenticated
  using (public.can_view_interaction_request(request_id));

create policy "layers: participante aprovado adiciona comentario"
  on public.story_layers for insert
  to authenticated
  with check (
    author_id = (select auth.uid())
    and layer_type = 'reader_comment'
    and public.is_approved_commenter(story_layers.story_id)
    and exists (
      select 1
      from public.stories s
      where s.id = story_layers.story_id
        and public.can_read_story(s)
    )
  );

create policy "layers: autor do relato apaga comentario de terceiro"
  on public.story_layers for delete
  to authenticated
  using (
    layer_type = 'reader_comment'
    and public.is_story_author(story_layers.story_id)
  );

grant select, delete on public.story_interaction_requests to authenticated;
grant select on public.story_interaction_approvals to authenticated;
grant execute on function public.is_approved_commenter(uuid) to authenticated;
grant execute on function public.is_interaction_approver(uuid) to authenticated;
grant execute on function public.can_view_interaction_request(uuid) to authenticated;

create table if not exists public.notifications (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references public.profiles (id) on delete cascade,
  actor_id   uuid references public.profiles (id) on delete set null,
  type       text not null check (type in (
               'cited_in_story',
               'story_new_citation',
               'citation_approved',
               'citation_declined',
               'citation_adjust_requested',
               'story_reply',
               'author_note',
               'interaction_request',
               'interaction_approved',
               'interaction_declined',
               'who_contribution'
             )),
  title      text not null,
  body       text,
  link       text not null,
  story_id   uuid references public.stories (id) on delete cascade,
  emailed_at timestamptz,
  read_at    timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists notifications_user_created_idx
  on public.notifications (user_id, created_at desc);
create index if not exists notifications_user_unread_idx
  on public.notifications (user_id) where read_at is null;
create index if not exists notifications_story_idx
  on public.notifications (story_id);
create index if not exists notifications_pending_email_idx
  on public.notifications (story_id, created_at) where emailed_at is null;

alter table public.notifications enable row level security;

create policy "notifications: usuario le as proprias"
  on public.notifications for select
  to authenticated
  using (user_id = (select auth.uid()));

create policy "notifications: usuario marca como lida"
  on public.notifications for update
  to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create policy "notifications: usuario apaga as proprias"
  on public.notifications for delete
  to authenticated
  using (user_id = (select auth.uid()));

grant select, update, delete on public.notifications to authenticated;

do $$
begin
  if not exists (
    select 1
    from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'notifications'
  ) then
    alter publication supabase_realtime add table public.notifications;
  end if;
end
$$;

create or replace function public.notify_on_citation_insert()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_email       text;
  v_target_user uuid;
  v_story_title text;
  v_author_id   uuid;
  v_visibility  text;
  v_author_name text;
  v_recipient   uuid;
  v_title       text;
  v_body        text;
begin
  select s.title, s.author_id, s.visibility, coalesce(nullif(p.display_name, ''), 'Alguém')
    into v_story_title, v_author_id, v_visibility, v_author_name
  from public.stories s
  join public.profiles p on p.id = s.author_id
  where s.id = new.story_id;

  if v_author_id is null then
    return new;
  end if;

  if new.status = 'pending' then
    v_email := nullif(btrim(coalesce(new.contact_email, '')), '');
    if v_email is not null then
      select u.id into v_target_user
      from auth.users u
      where lower(u.email) = lower(v_email)
      limit 1;

      if v_target_user is not null and v_target_user <> v_author_id then
        insert into public.notifications (user_id, actor_id, type, title, body, link, story_id)
        values (
          v_target_user,
          v_author_id,
          'cited_in_story',
          v_author_name || ' citou você em "' || v_story_title || '"',
          'Leia o relato e escolha se aprova seu nome.',
          '/convite/' || new.invite_token,
          new.story_id
        );
      end if;
    end if;
  end if;

  if v_visibility not in ('private', 'legacy_vault') then
    if new.layer_id is not null then
      v_title := v_author_name || ' citou uma nova pessoa em uma nota de "' || v_story_title || '"';
    else
      v_title := v_author_name || ' citou uma nova pessoa em "' || v_story_title || '"';
    end if;

    if new.status = 'anonymized' then
      v_body := 'Uma nova citação anonimizada foi adicionada ao relato.';
    else
      v_body := 'A nova pessoa citada foi convidada e aguarda aprovação do nome.';
    end if;

    for v_recipient in
      select distinct c.counterpart_profile_id
      from public.story_citations c
      where c.story_id = new.story_id
        and c.id <> new.id
        and c.status = 'approved'
        and c.counterpart_profile_id is not null
        and c.counterpart_profile_id <> v_author_id
        and (v_target_user is null or c.counterpart_profile_id <> v_target_user)
    loop
      insert into public.notifications (user_id, actor_id, type, title, body, link, story_id)
      values (
        v_recipient,
        v_author_id,
        'story_new_citation',
        v_title,
        v_body,
        '/relato/' || new.story_id::text,
        new.story_id
      );
    end loop;
  end if;

  return new;
end;
$$;

drop trigger if exists notify_citation_insert_trigger on public.story_citations;
create trigger notify_citation_insert_trigger
  after insert on public.story_citations
  for each row execute function public.notify_on_citation_insert();

create or replace function public.notify_on_layer_insert()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_story_author uuid;
  v_story_title  text;
  v_visibility   text;
  v_actor_name   text;
  v_notif_type   text;
  v_notif_title  text;
  v_recipient    uuid;
begin
  select s.author_id, s.title, s.visibility
    into v_story_author, v_story_title, v_visibility
  from public.stories s
  where s.id = new.story_id;

  if v_story_author is null or v_visibility in ('private', 'legacy_vault') then
    return new;
  end if;

  select coalesce(nullif(p.display_name, ''), 'Alguém')
    into v_actor_name
  from public.profiles p
  where p.id = new.author_id;

  v_actor_name := coalesce(v_actor_name, 'Alguém');

  if new.layer_type = 'author_note' then
    v_notif_type := 'author_note';
    v_notif_title := v_actor_name || ' adicionou uma nota em "' || v_story_title || '"';
  elsif new.layer_type = 'counterpart_complement' then
    v_notif_type := 'story_reply';
    v_notif_title := v_actor_name || ' respondeu com sua versão em "' || v_story_title || '"';
  else
    v_notif_type := 'story_reply';
    v_notif_title := v_actor_name || ' comentou em "' || v_story_title || '"';
  end if;

  for v_recipient in
    select distinct recipient_id
    from (
      select v_story_author as recipient_id
      union all
      select c.counterpart_profile_id as recipient_id
      from public.story_citations c
      where c.story_id = new.story_id
        and c.status = 'approved'
        and c.counterpart_profile_id is not null
      union all
      select r.requester_id as recipient_id
      from public.story_interaction_requests r
      where v_visibility = 'public'
        and r.story_id = new.story_id
        and r.status = 'approved'
    ) targets
    where recipient_id is not null
      and recipient_id <> new.author_id
  loop
    insert into public.notifications (user_id, actor_id, type, title, body, link, story_id)
    values (
      v_recipient,
      new.author_id,
      v_notif_type,
      v_notif_title,
      left(new.body, 200),
      '/relato/' || new.story_id::text,
      new.story_id
    );
  end loop;

  return new;
end;
$$;

drop trigger if exists notify_layer_insert_trigger on public.story_layers;
create trigger notify_layer_insert_trigger
  after insert on public.story_layers
  for each row execute function public.notify_on_layer_insert();

create or replace function public.request_story_interaction(
  p_story_id uuid,
  p_message  text default ''
)
returns public.story_interaction_requests
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid            uuid;
  v_story          public.stories;
  v_existing       public.story_interaction_requests;
  v_req            public.story_interaction_requests;
  v_requester_name text;
  v_clean_msg      text;
  v_approver_id    uuid;
begin
  v_uid := (select auth.uid());
  if v_uid is null then
    raise exception 'Entre na sua conta para solicitar permissão para comentar.';
  end if;

  select * into v_story
  from public.stories s
  where s.id = p_story_id;

  if not found or not public.can_read_story(v_story) then
    raise exception 'Relato não encontrado ou sem permissão de leitura.';
  end if;

  if v_story.author_id = v_uid then
    raise exception 'Você é o autor deste relato e já pode adicionar notas.';
  end if;

  if public.is_approved_counterpart(p_story_id) then
    raise exception 'Você já é citado(a) aprovado(a) neste relato e pode publicar seu complemento.';
  end if;

  select * into v_existing
  from public.story_interaction_requests r
  where r.story_id = p_story_id
    and r.requester_id = v_uid;

  if found then
    if v_existing.status = 'pending' then
      raise exception 'Você já enviou uma solicitação e ela está aguardando as partes.';
    elsif v_existing.status = 'approved' then
      raise exception 'Sua participação já foi aprovada pelas partes.';
    else
      raise exception 'Sua solicitação anterior não foi aceita pelas partes.';
    end if;
  end if;

  v_clean_msg := left(btrim(coalesce(p_message, '')), 600);

  insert into public.story_interaction_requests (story_id, requester_id, message, status)
  values (p_story_id, v_uid, v_clean_msg, 'pending')
  returning * into v_req;

  insert into public.story_interaction_approvals (request_id, approver_id, role, decision)
  values (v_req.id, v_story.author_id, 'author', 'pending')
  on conflict (request_id, approver_id) do nothing;

  insert into public.story_interaction_approvals (request_id, approver_id, role, decision)
  select distinct v_req.id, c.counterpart_profile_id, 'counterpart', 'pending'
  from public.story_citations c
  where c.story_id = p_story_id
    and c.status = 'approved'
    and c.counterpart_profile_id is not null
    and c.counterpart_profile_id <> v_story.author_id
    and c.counterpart_profile_id <> v_uid
  on conflict (request_id, approver_id) do nothing;

  select coalesce(nullif(p.display_name, ''), 'Alguém')
    into v_requester_name
  from public.profiles p
  where p.id = v_uid;

  for v_approver_id in
    select a.approver_id
    from public.story_interaction_approvals a
    where a.request_id = v_req.id
  loop
    insert into public.notifications (user_id, actor_id, type, title, body, link, story_id)
    values (
      v_approver_id,
      v_uid,
      'interaction_request',
      coalesce(v_requester_name, 'Alguém') || ' pediu para comentar em "' || v_story.title || '"',
      coalesce(nullif(v_clean_msg, ''), 'Aguardando aceitação das partes envolvidas.'),
      '/relato/' || p_story_id::text,
      p_story_id
    );
  end loop;

  return v_req;
end;
$$;

create or replace function public.decide_story_interaction(
  p_request_id uuid,
  p_decision   text
)
returns public.story_interaction_requests
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid         uuid;
  v_req         public.story_interaction_requests;
  v_story_title text;
  v_actor_name  text;
  v_pending_cnt integer;
begin
  v_uid := (select auth.uid());
  if v_uid is null then
    raise exception 'É necessário entrar para responder.';
  end if;

  if p_decision not in ('approved', 'declined') then
    raise exception 'Decisão inválida.';
  end if;

  select * into v_req
  from public.story_interaction_requests r
  where r.id = p_request_id
  for update;

  if not found then
    raise exception 'Solicitação não encontrada.';
  end if;

  if v_req.status <> 'pending' then
    raise exception 'Esta solicitação já foi encerrada.';
  end if;

  update public.story_interaction_approvals
  set decision = p_decision,
      decided_at = now()
  where request_id = p_request_id
    and approver_id = v_uid;

  if not found then
    raise exception 'Você não é uma das partes avaliadoras desta solicitação.';
  end if;

  select s.title into v_story_title
  from public.stories s
  where s.id = v_req.story_id;

  select coalesce(nullif(p.display_name, ''), 'Uma das partes')
    into v_actor_name
  from public.profiles p
  where p.id = v_uid;

  if p_decision = 'declined' then
    update public.story_interaction_requests
    set status = 'declined',
        resolved_at = now()
    where id = p_request_id
    returning * into v_req;

    insert into public.notifications (user_id, actor_id, type, title, body, link, story_id)
    values (
      v_req.requester_id,
      v_uid,
      'interaction_declined',
      'Solicitação para comentar em "' || v_story_title || '" não aceita',
      coalesce(v_actor_name, 'Uma das partes') || ' optou por manter a conversa reservada.',
      '/relato/' || v_req.story_id::text,
      v_req.story_id
    );
  else
    select count(*) into v_pending_cnt
    from public.story_interaction_approvals a
    where a.request_id = p_request_id
      and a.decision <> 'approved';

    if v_pending_cnt = 0 then
      update public.story_interaction_requests
      set status = 'approved',
          resolved_at = now()
      where id = p_request_id
      returning * into v_req;

      insert into public.notifications (user_id, actor_id, type, title, body, link, story_id)
      values (
        v_req.requester_id,
        v_uid,
        'interaction_approved',
        'Você foi liberado(a) para comentar em "' || v_story_title || '"',
        'Todas as partes aceitaram sua participação.',
        '/relato/' || v_req.story_id::text,
        v_req.story_id
      );
    end if;
  end if;

  return v_req;
end;
$$;

grant execute on function public.request_story_interaction(uuid, text) to authenticated;
grant execute on function public.decide_story_interaction(uuid, text) to authenticated;

-- ===========================================================================
-- 8. MODERAÇÃO ADMIN (exclusão de mensagens/relatos e camadas)
-- ===========================================================================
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

create policy "stories: admin apaga qualquer relato"
  on public.stories for delete
  to authenticated
  using (public.is_admin());

create policy "layers: admin apaga qualquer camada"
  on public.story_layers for delete
  to authenticated
  using (public.is_admin());

create policy "citations: admin le citacoes"
  on public.story_citations for select
  to authenticated
  using (public.is_admin());

create policy "citations: admin apaga qualquer citacao"
  on public.story_citations for delete
  to authenticated
  using (public.is_admin());

create policy "interaction_requests: admin le solicitacoes"
  on public.story_interaction_requests for select
  to authenticated
  using (public.is_admin());

create policy "interaction_requests: admin apaga qualquer solicitacao"
  on public.story_interaction_requests for delete
  to authenticated
  using (public.is_admin());

create policy "who_contributions: admin apaga qualquer contribuicao"
  on public.who_contributions for delete
  to authenticated
  using (public.is_admin());

create policy "story_photos_admin_delete"
  on storage.objects for delete
  to authenticated
  using (
    bucket_id in ('story-photos-public', 'story-photos-private')
    and public.is_admin()
  );

-- ===========================================================================
-- 9. KEEPALIVE INTERNO (evita pausa por inatividade sem sujar o acervo)
-- ===========================================================================
create table if not exists public.app_keepalive (
  id         smallint primary key default 1 check (id = 1),
  last_ping  timestamptz not null default now(),
  ping_count bigint not null default 0,
  source     text not null default 'init'
);

alter table public.app_keepalive enable row level security;

grant select, insert, update on public.app_keepalive to service_role;

insert into public.app_keepalive (id, last_ping, ping_count, source)
values (1, now() - interval '1 day', 0, 'init')
on conflict (id) do nothing;

grant select, insert, update, delete on all tables in schema public to service_role;
