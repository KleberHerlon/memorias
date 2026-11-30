-- ============================================================================
-- MEMÓRIAS — Migração: vínculo e contexto em "Quem sou eu"
-- ----------------------------------------------------------------------------
-- Adiciona a identificação do vínculo e do contexto/época de quem envia uma
-- memória sobre o proprietário, e atualiza o RPC de envio para salvar esses
-- campos (envio público via token válido de 21 dias).
--
-- Idempotente: pode rodar quantas vezes quiser, sem erro e sem perder dados.
-- ============================================================================

-- 1) Colunas na tabela de contribuições
alter table public.who_contributions
  add column if not exists relationship text;

alter table public.who_contributions
  add column if not exists context_note text;

-- 2) RPC de envio: aceita e grava vínculo + contexto.
--    (Removemos a assinatura antiga de 3 argumentos para não deixar overloads.)
drop function if exists public.submit_who_contribution(text, text, text);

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
