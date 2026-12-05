-- In-app notices when a flash or Day is screenshotted / opened, and when
-- a friend request is sent or accepted. Also publish story_audience for
-- custom Day visibility. RLS stays on; these functions are definer-only.

create or replace function private.notify(
  uid uuid,
  kind text,
  actor uuid,
  dedupe text,
  snap uuid default null,
  item uuid default null,
  friendship uuid default null
)
returns void
language plpgsql
security definer
set search_path = private, public, pg_temp
as $$
begin
  if uid is null or uid = actor then
    return;
  end if;
  insert into public.notifications (user_id, kind, actor_id, snap_id, story_item_id, friendship_id, dedupe_key)
  values (uid, kind, actor, snap, item, friendship, dedupe)
  on conflict (user_id, dedupe_key) do nothing;
end;
$$;

create or replace function private.tg_delivery_notices()
returns trigger
language plpgsql
security definer
set search_path = private, public, pg_temp
as $$
declare
  author uuid;
begin
  select s.author_id into author from public.snaps s where s.id = new.snap_id;
  if author is null then
    return new;
  end if;
  if new.status = 'opened' and (tg_op = 'INSERT' or old.status is distinct from 'opened') then
    perform private.notify(author, 'snap_opened', new.recipient_id, 'snap_opened:' || new.id, new.snap_id);
  end if;
  if new.screenshot_at is not null and (tg_op = 'INSERT' or old.screenshot_at is null) then
    perform private.notify(author, 'snap_screenshot', new.recipient_id, 'snap_screenshot:' || new.id, new.snap_id);
  end if;
  return new;
end;
$$;

drop trigger if exists snap_deliveries_notices on public.snap_deliveries;
create trigger snap_deliveries_notices
  after insert or update of status, screenshot_at on public.snap_deliveries
  for each row execute function private.tg_delivery_notices();

create or replace function private.tg_story_screenshot_notice()
returns trigger
language plpgsql
security definer
set search_path = private, public, pg_temp
as $$
declare
  author uuid;
begin
  if new.screenshot_at is null then
    return new;
  end if;
  if tg_op = 'UPDATE' and old.screenshot_at is not null then
    return new;
  end if;
  select i.author_id into author from public.story_items i where i.id = new.story_item_id;
  if author is null then
    return new;
  end if;
  perform private.notify(author, 'story_screenshot', new.viewer_id, 'story_screenshot:' || new.story_item_id || ':' || new.viewer_id, null, new.story_item_id);
  return new;
end;
$$;

drop trigger if exists story_views_screenshot_notice on public.story_views;
create trigger story_views_screenshot_notice
  after insert or update of screenshot_at on public.story_views
  for each row execute function private.tg_story_screenshot_notice();

create or replace function private.tg_friendship_notices()
returns trigger
language plpgsql
security definer
set search_path = private, public, pg_temp
as $$
declare
  other uuid;
begin
  if new.status = 'pending' and (tg_op = 'INSERT' or old.status is distinct from 'pending') then
    other := case when new.requester_id = new.user_a then new.user_b else new.user_a end;
    perform private.notify(other, 'friend_request', new.requester_id, 'friend_request:' || new.id, null, null, new.id);
  end if;
  if new.status = 'accepted' and (tg_op = 'INSERT' or old.status is distinct from 'accepted') then
    perform private.notify(new.requester_id, 'friend_accepted',
      case when new.requester_id = new.user_a then new.user_b else new.user_a end,
      'friend_accepted:' || new.id, null, null, new.id);
  end if;
  return new;
end;
$$;

drop trigger if exists friendships_notices on public.friendships;
create trigger friendships_notices
  after insert or update of status on public.friendships
  for each row execute function private.tg_friendship_notices();

revoke all on function private.notify(uuid, text, uuid, text, uuid, uuid, uuid) from public, anon, authenticated;
revoke all on function private.tg_delivery_notices() from public, anon, authenticated;
revoke all on function private.tg_story_screenshot_notice() from public, anon, authenticated;
revoke all on function private.tg_friendship_notices() from public, anon, authenticated;

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'story_audience'
  ) then
    alter table public.story_audience replica identity full;
    alter publication supabase_realtime add table public.story_audience;
  end if;
end;
$$;
