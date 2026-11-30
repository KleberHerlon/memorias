-- ============================================================================
-- MEMÓRIAS — Migração: convites de "Quem sou eu" reutilizáveis por 21 dias
-- ----------------------------------------------------------------------------
-- Permite que o mesmo link de convite de "Quem sou eu" seja compartilhado e
-- respondido por várias pessoas durante toda a janela de 21 dias (expirando
-- apenas após expires_at, e nunca após a primeira resposta).
--
-- Idempotente: pode rodar quantas vezes quiser, sem erro e sem perder dados.
-- ============================================================================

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

update public.who_invites
set status = 'pending'
where status = 'submitted'
  and expires_at > now();
