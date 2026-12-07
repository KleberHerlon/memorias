-- ============================================================================
-- MEMÓRIAS — Migração: notificações de novas citações para contrapartes,
--                     contatos WhatsApp e rastreio de disparo por e-mail.
-- ============================================================================

-- 1. Columns for WhatsApp contact, email notification preference, and email dispatch tracking
alter table public.story_citations
  add column if not exists contact_whatsapp text;

alter table public.profiles
  add column if not exists whatsapp text;

alter table public.profiles
  add column if not exists email_notifications boolean not null default true;

alter table public.notifications
  add column if not exists emailed_at timestamptz;

create index if not exists notifications_pending_email_idx
  on public.notifications (story_id, created_at)
  where emailed_at is null;

grant select, insert, update, delete on all tables in schema public to service_role;

-- 2. Add 'story_new_citation' notification type
alter table public.notifications
  drop constraint if exists notifications_type_check;

alter table public.notifications
  add constraint notifications_type_check
  check (type in (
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
  ));

-- 3. Update notify_on_citation_insert: notify newly cited user (if account exists)
--    AND notify all other already-approved counterparts on the same story (without leaking unapproved name)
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

  -- A) Notify the newly cited person if pending and their contact_email matches an existing account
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

  -- B) Notify all OTHER already-approved counterparts on the same story (when story is readable by them)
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

-- 4. Update respond_to_invite: when a cited person approves, notify the author AND other already-approved counterparts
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
