-- ============================================================================
-- MEMÓRIAS — Migração: "Quem sou eu"
-- ----------------------------------------------------------------------------
-- Permite que o dono da conta convide terceiros a escrever memórias sobre ele
-- ou sobre vivências compartilhadas, e faça a curadoria do que entra no perfil.
--
--   * Convite com link exclusivo válido por 21 dias (who_invites)
--   * Contribuições enviadas pelo convidado (who_contributions)
--   * RLS: curadoria apenas pelo dono; envio via token válido (RPC)
--   * Envio do convidado permitido sem criar conta (RPC security definer)
--
-- Idempotente: pode rodar quantas vezes quiser, sem erro e sem perder dados.
-- ============================================================================

create extension if not exists pgcrypto;

grant usage on schema public to anon, authenticated;

-- ---------------------------------------------------------------------------
-- 1. Tabelas
-- ---------------------------------------------------------------------------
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

-- ---------------------------------------------------------------------------
-- 2. Funções auxiliares (security definer)
-- ---------------------------------------------------------------------------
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

-- ---------------------------------------------------------------------------
-- 3. Row Level Security
-- ---------------------------------------------------------------------------
alter table public.who_invites enable row level security;
alter table public.who_contributions enable row level security;

drop policy if exists "who_invites: dono gerencia seus convites" on public.who_invites;
create policy "who_invites: dono gerencia seus convites"
  on public.who_invites for all
  using (owner_id = auth.uid())
  with check (owner_id = auth.uid());

drop policy if exists "who_contributions: leitura de aprovados ou do dono" on public.who_contributions;
create policy "who_contributions: leitura de aprovados ou do dono"
  on public.who_contributions for select
  using (owner_id = auth.uid() or status = 'approved');

drop policy if exists "who_contributions: dono faz curadoria" on public.who_contributions;
create policy "who_contributions: dono faz curadoria"
  on public.who_contributions for update
  using (owner_id = auth.uid())
  with check (owner_id = auth.uid());

drop policy if exists "who_contributions: dono apaga" on public.who_contributions;
create policy "who_contributions: dono apaga"
  on public.who_contributions for delete
  using (owner_id = auth.uid());

-- ---------------------------------------------------------------------------
-- 4. RPCs — contexto público e envio do convidado (via token válido)
-- ---------------------------------------------------------------------------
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
-- 5. Grants
-- ---------------------------------------------------------------------------
grant select, insert, update, delete on public.who_invites to authenticated;

grant select on public.who_contributions to anon, authenticated;
grant update, delete on public.who_contributions to authenticated;
