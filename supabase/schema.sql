-- ============================================================================
-- MEMÓRIAS — Schema Supabase (PostgreSQL + Row Level Security)
-- ----------------------------------------------------------------------------
-- Acervo digital herdável de histórias de vida.
-- Regras principais:
--   * Congelamento do relato após 30 dias de published_at (texto original imutável)
--   * Convites a citados com expiração automática em 21 dias
--   * 3 níveis de visibilidade: public | family_cited | legacy_vault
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
  id               uuid primary key references auth.users (id) on delete cascade,
  display_name     text not null default '',
  avatar_url       text,
  bio              text,
  pass_the_baton   boolean not null default false,
  last_active_at   timestamptz,
  created_at       timestamptz not null default now()
);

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
                'counterpart_complement'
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
    s.author_id = auth.uid()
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
  c public.story_citations;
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

  if p_action = 'approve' then
    if auth.uid() is null then
      raise exception 'É necessário entrar para aprovar.';
    end if;
    update public.story_citations
    set status = 'approved',
        responded_at = now(),
        counterpart_profile_id = auth.uid()
    where id = c.id
    returning * into c;

  elsif p_action = 'decline' then
    update public.story_citations
    set status = 'declined',
        responded_at = now()
    where id = c.id
    returning * into c;

  elsif p_action = 'request_adjust' then
    update public.story_citations
    set note_to_author = coalesce(p_note, note_to_author),
        responded_at = now()
    where id = c.id
    returning * into c;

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


grant select, insert, update, delete on public.who_invites to authenticated;
grant select on public.who_contributions to anon, authenticated;
grant update, delete on public.who_contributions to authenticated;
