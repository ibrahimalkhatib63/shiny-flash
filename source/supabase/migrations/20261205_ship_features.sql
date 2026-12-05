-- Ship-readiness pass: account deletion, data export, web push plumbing,
-- chat / story-view notices. No legal text lives here.

create extension if not exists pg_net with schema extensions;

-- ---------------------------------------------------------------- delete my account
create or replace function public.delete_my_account()
returns void
language plpgsql
security definer
set search_path = public, private, auth, pg_temp
as $$
declare
  uid uuid := auth.uid();
begin
  if uid is null then
    raise exception 'not signed in' using errcode = '28000';
  end if;
  -- conversations.created_by is ON DELETE RESTRICT: remove threads this user opened.
  delete from public.conversations where created_by = uid;
  update public.messages set saved_by = null where saved_by = uid;
  delete from auth.users where id = uid;
end;
$$;
revoke all on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;

-- ---------------------------------------------------------------- export my data
-- SECURITY INVOKER: only rows RLS already lets the caller read. Media bytes are
-- left out (metadata only) so the file stays small.
create or replace function public.export_my_data()
returns jsonb
language sql
stable
security invoker
set search_path = public, pg_temp
as $$
  select jsonb_build_object(
    'exported_at', now(),
    'profile', (select to_jsonb(p) - 'qr_token' - 'avatar_path' from public.profiles p where p.id = auth.uid()),
    'friendships', coalesce((select jsonb_agg(to_jsonb(f)) from public.friendships f
      where auth.uid() in (f.user_a, f.user_b)), '[]'::jsonb),
    'messages_sent', coalesce((select jsonb_agg(jsonb_build_object(
        'id', m.id, 'conversation_id', m.conversation_id, 'kind', m.kind, 'body', m.body,
        'created_at', m.created_at, 'deleted_at', m.deleted_at))
      from public.messages m where m.sender_id = auth.uid()), '[]'::jsonb),
    'snaps_sent', coalesce((select jsonb_agg(jsonb_build_object(
        'id', s.id, 'kind', s.kind, 'view_seconds', s.view_seconds, 'created_at', s.created_at))
      from public.snaps s where s.author_id = auth.uid()), '[]'::jsonb),
    'memories', coalesce((select jsonb_agg(jsonb_build_object(
        'id', mm.id, 'snap_id', mm.snap_id, 'taken_at', mm.taken_at, 'source', mm.source))
      from public.memories mm where mm.owner_id = auth.uid()), '[]'::jsonb),
    'story_items', coalesce((select jsonb_agg(jsonb_build_object(
        'id', i.id, 'posted_at', i.posted_at, 'expires_at', i.expires_at, 'privacy', i.privacy_snapshot))
      from public.story_items i where i.author_id = auth.uid()), '[]'::jsonb),
    'streaks', coalesce((select jsonb_agg(to_jsonb(k)) from public.streaks k
      where auth.uid() in (k.user_a, k.user_b)), '[]'::jsonb),
    'notifications', coalesce((select jsonb_agg(jsonb_build_object(
        'id', n.id, 'kind', n.kind, 'created_at', n.created_at, 'read_at', n.read_at))
      from public.notifications n where n.user_id = auth.uid()), '[]'::jsonb)
  );
$$;
revoke all on function public.export_my_data() from public, anon;
grant execute on function public.export_my_data() to authenticated;

-- ---------------------------------------------------------------- web push storage
create table if not exists public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  user_agent text,
  created_at timestamptz not null default now()
);
create index if not exists push_subscriptions_user on public.push_subscriptions (user_id);
alter table public.push_subscriptions enable row level security;
drop policy if exists push_subscriptions_own on public.push_subscriptions;
create policy push_subscriptions_own on public.push_subscriptions
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

alter table public.notifications add column if not exists push_sent_at timestamptz;

create table if not exists private.push_config (
  key text primary key,
  value text not null
);
revoke all on private.push_config from public, anon, authenticated;

-- service_role only: the edge function stores / reads its VAPID pair here.
create or replace function public.push_config_get(k text)
returns text
language sql
security definer
set search_path = private, pg_temp
as $$ select value from private.push_config where key = k $$;
create or replace function public.push_config_set(k text, v text)
returns void
language sql
security definer
set search_path = private, pg_temp
as $$ insert into private.push_config(key, value) values (k, v)
      on conflict (key) do update set value = excluded.value $$;
revoke all on function public.push_config_get(text) from public, anon, authenticated;
revoke all on function public.push_config_set(text, text) from public, anon, authenticated;
grant execute on function public.push_config_get(text) to service_role;
grant execute on function public.push_config_set(text, text) to service_role;

-- fire the edge function for every new notification (url / key are rows in
-- private.push_config, inserted out-of-band, never committed).
create or replace function private.tg_notification_push()
returns trigger
language plpgsql
security definer
set search_path = private, public, extensions, pg_temp
as $$
declare
  fn_url text;
  fn_key text;
begin
  select value into fn_url from private.push_config where key = 'push_fn_url';
  select value into fn_key from private.push_config where key = 'push_fn_key';
  if fn_url is null or fn_key is null then
    return new;
  end if;
  perform net.http_post(
    url := fn_url,
    headers := jsonb_build_object('Content-Type', 'application/json', 'Authorization', 'Bearer ' || fn_key, 'apikey', fn_key),
    body := jsonb_build_object('action', 'send', 'notification_id', new.id)
  );
  return new;
exception when others then
  return new; -- push must never block the write that caused it
end;
$$;
revoke all on function private.tg_notification_push() from public, anon, authenticated;
drop trigger if exists notifications_push on public.notifications;
create trigger notifications_push after insert on public.notifications
  for each row execute function private.tg_notification_push();

-- ---------------------------------------------------------------- chat + story view notices
create or replace function private.tg_message_notice()
returns trigger
language plpgsql
security definer
set search_path = private, public, pg_temp
as $$
declare
  r record;
begin
  if new.kind not in ('text', 'snap') then
    return new;
  end if;
  for r in
    select cm.user_id from public.conversation_members cm
    where cm.conversation_id = new.conversation_id and cm.user_id <> new.sender_id and cm.left_at is null
  loop
    insert into public.notifications (user_id, kind, actor_id, message_id, dedupe_key)
    values (r.user_id, 'chat_message', new.sender_id, new.id, 'chat_message:' || new.id || ':' || r.user_id)
    on conflict (user_id, dedupe_key) do nothing;
  end loop;
  return new;
end;
$$;
revoke all on function private.tg_message_notice() from public, anon, authenticated;
drop trigger if exists messages_notice on public.messages;
create trigger messages_notice after insert on public.messages
  for each row execute function private.tg_message_notice();

create or replace function private.tg_story_view_notice()
returns trigger
language plpgsql
security definer
set search_path = private, public, pg_temp
as $$
declare
  author uuid;
begin
  select i.author_id into author from public.story_items i where i.id = new.story_item_id;
  perform private.notify(author, 'story_view', new.viewer_id, 'story_view:' || new.story_item_id || ':' || new.viewer_id, null, new.story_item_id);
  return new;
end;
$$;
revoke all on function private.tg_story_view_notice() from public, anon, authenticated;
drop trigger if exists story_views_notice on public.story_views;
create trigger story_views_notice after insert on public.story_views
  for each row execute function private.tg_story_view_notice();
