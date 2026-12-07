-- ============================================================================
-- MEMÓRIAS — Migração: tabela interna de heartbeat (app_keepalive)
-- ----------------------------------------------------------------------------
-- Mantém registro silencioso de pings periódicos (sem aparecer no acervo e
-- sem criar usuários fictícios). RLS ativada sem policies públicas: acesso
-- restrito à service_role (Edge Function keepalive).
-- ============================================================================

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
