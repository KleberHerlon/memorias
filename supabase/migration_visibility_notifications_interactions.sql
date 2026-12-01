-- ============================================================================
-- MEMÓRIAS — Migração: visibilidade 'private', notificações e interação
--                     de terceiros mediante aceitação das partes.
-- ============================================================================

-- ---------------------------------------------------------------------------
-- 1. Visibilidade 'private' + ajuste em can_read_story e can_read_private_story_photo
-- ---------------------------------------------------------------------------
alter table public.stories
  drop constraint if exists stories_visibility_check;

alter table public.stories
  add constraint stories_visibility_check
  check (visibility in ('public', 'family_cited', 'private', 'legacy_vault'));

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

-- ---------------------------------------------------------------------------
-- 2. Solicitações de interação de terceiros + aprovações das partes
-- ---------------------------------------------------------------------------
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

alter table public.story_layers
  drop constraint if exists story_layers_layer_type_check;

alter table public.story_layers
  add constraint story_layers_layer_type_check
  check (layer_type in ('author_note', 'counterpart_complement', 'reader_comment'));

-- Funções auxiliares (evitam recursão nas policies)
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

drop policy if exists "interaction_requests: leitura pelas partes ou solicitante" on public.story_interaction_requests;
create policy "interaction_requests: leitura pelas partes ou solicitante"
  on public.story_interaction_requests for select
  to authenticated
  using (
    requester_id = (select auth.uid())
    or public.is_story_author(story_id)
    or public.is_interaction_approver(id)
  );

drop policy if exists "interaction_requests: solicitante cancela ou autor remove" on public.story_interaction_requests;
create policy "interaction_requests: solicitante cancela ou autor remove"
  on public.story_interaction_requests for delete
  to authenticated
  using (
    (requester_id = (select auth.uid()) and status = 'pending')
    or public.is_story_author(story_id)
  );

drop policy if exists "interaction_approvals: leitura pelos envolvidos" on public.story_interaction_approvals;
create policy "interaction_approvals: leitura pelos envolvidos"
  on public.story_interaction_approvals for select
  to authenticated
  using (public.can_view_interaction_request(request_id));

drop policy if exists "layers: participante aprovado adiciona comentario" on public.story_layers;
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

drop policy if exists "layers: autor do relato apaga comentario de terceiro" on public.story_layers;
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

-- ---------------------------------------------------------------------------
-- 3. Notificações no app + Realtime
-- ---------------------------------------------------------------------------
create table if not exists public.notifications (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references public.profiles (id) on delete cascade,
  actor_id   uuid references public.profiles (id) on delete set null,
  type       text not null check (type in (
               'cited_in_story',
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
  read_at    timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists notifications_user_created_idx
  on public.notifications (user_id, created_at desc);
create index if not exists notifications_user_unread_idx
  on public.notifications (user_id) where read_at is null;
create index if not exists notifications_story_idx
  on public.notifications (story_id);

alter table public.notifications enable row level security;

drop policy if exists "notifications: usuario le as proprias" on public.notifications;
create policy "notifications: usuario le as proprias"
  on public.notifications for select
  to authenticated
  using (user_id = (select auth.uid()));

drop policy if exists "notifications: usuario marca como lida" on public.notifications;
create policy "notifications: usuario marca como lida"
  on public.notifications for update
  to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

drop policy if exists "notifications: usuario apaga as proprias" on public.notifications;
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

-- ---------------------------------------------------------------------------
-- 4. Triggers e RPCs para notificações e fluxo de aceitação das partes
-- ---------------------------------------------------------------------------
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
  v_author_name text;
begin
  if new.status <> 'pending' then
    return new;
  end if;

  v_email := nullif(btrim(coalesce(new.contact_email, '')), '');
  if v_email is null then
    return new;
  end if;

  select u.id into v_target_user
  from auth.users u
  where lower(u.email) = lower(v_email)
  limit 1;

  if v_target_user is null then
    return new;
  end if;

  select s.title, s.author_id, coalesce(nullif(p.display_name, ''), 'Alguém')
    into v_story_title, v_author_id, v_author_name
  from public.stories s
  join public.profiles p on p.id = s.author_id
  where s.id = new.story_id;

  if v_author_id is null or v_target_user = v_author_id then
    return new;
  end if;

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
  v_uid         uuid;
  v_actor_name  text;
  v_req         record;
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

  select s.title, s.author_id
    into v_story_title, v_author_id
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
