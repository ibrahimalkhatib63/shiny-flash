-- Streak increments (photo/video only), expiry/purge jobs, and Realtime
-- publication. Free-tier: SQL jobs via pg_cron when the extension is
-- available, plus a callable RPC so hydrate can run the same work.

create or replace function private.apply_flash_streak(sender uuid, recipient uuid)
returns void
language plpgsql
security definer
set search_path = private, public, pg_temp
as $$
declare
  a uuid;
  b uuid;
  rec public.streaks%rowtype;
  now_ts timestamptz := now();
  both_sent boolean;
begin
  if sender is null or recipient is null or sender = recipient then
    return;
  end if;
  if not private.are_friends(sender, recipient) then
    return;
  end if;

  a := public.pair_low(sender, recipient);
  b := public.pair_high(sender, recipient);

  insert into public.streaks (user_a, user_b, count, status)
  values (a, b, 0, 'inactive')
  on conflict (user_a, user_b) do nothing;

  select * into rec from public.streaks where user_a = a and user_b = b for update;

  if rec.status = 'active' and rec.expires_at is not null and rec.expires_at < now_ts then
    rec.count := 0;
    rec.status := 'expired';
    rec.last_snap_a_at := null;
    rec.last_snap_b_at := null;
    rec.current_period_start := null;
    rec.expires_at := null;
    rec.hourglass_at := null;
  end if;

  if sender = a then
    rec.last_snap_a_at := now_ts;
  else
    rec.last_snap_b_at := now_ts;
  end if;

  both_sent := rec.last_snap_a_at is not null and rec.last_snap_b_at is not null;

  if both_sent then
    rec.count := rec.count + 1;
    rec.status := 'active';
    rec.current_period_start := now_ts;
    rec.expires_at := now_ts + interval '24 hours';
    rec.hourglass_at := rec.expires_at - interval '4 hours';
    rec.last_snap_a_at := null;
    rec.last_snap_b_at := null;
  elsif rec.status is distinct from 'active' then
    rec.status := 'inactive';
    rec.current_period_start := now_ts;
    rec.expires_at := now_ts + interval '24 hours';
    rec.hourglass_at := rec.expires_at - interval '4 hours';
  end if;

  update public.streaks set
    count = rec.count,
    last_snap_a_at = rec.last_snap_a_at,
    last_snap_b_at = rec.last_snap_b_at,
    current_period_start = rec.current_period_start,
    expires_at = rec.expires_at,
    hourglass_at = rec.hourglass_at,
    status = rec.status
  where user_a = a and user_b = b;
end;
$$;

create or replace function private.tg_delivery_apply_streak()
returns trigger
language plpgsql
security definer
set search_path = private, public, pg_temp
as $$
declare
  author uuid;
  kind text;
begin
  select s.author_id, s.kind into author, kind
  from public.snaps s
  where s.id = new.snap_id;
  if author is null or kind not in ('photo', 'video') then
    return new;
  end if;
  perform private.apply_flash_streak(author, new.recipient_id);
  return new;
end;
$$;

drop trigger if exists snap_deliveries_apply_streak on public.snap_deliveries;
create trigger snap_deliveries_apply_streak
  after insert on public.snap_deliveries
  for each row execute function private.tg_delivery_apply_streak();

create or replace function private.run_expiry_jobs()
returns jsonb
language plpgsql
security definer
set search_path = private, public, pg_temp
as $$
declare
  expired_deliveries int := 0;
  purged_snaps int := 0;
  deleted_messages int := 0;
  expired_streaks int := 0;
  hourglass_notices int := 0;
begin
  update public.snap_deliveries
  set status = 'expired'
  where status in ('pending', 'delivered')
    and expires_at < now();
  get diagnostics expired_deliveries = row_count;

  update public.snaps s
  set status = 'purged',
      purged_at = now(),
      media_path = null,
      poster_path = null
  where s.status is distinct from 'purged'
    and not exists (select 1 from public.memories m where m.snap_id = s.id)
    and exists (select 1 from public.snap_deliveries d where d.snap_id = s.id)
    and not exists (
      select 1 from public.snap_deliveries d
      where d.snap_id = s.id
        and not (
          d.status = 'expired'
          or d.saved_in_chat
          or (
            d.status = 'opened'
            and d.opened_at is not null
            and d.opened_at < now() - interval '10 minutes'
          )
        )
    );
  get diagnostics purged_snaps = row_count;

  update public.messages m
  set deleted_at = now(),
      body = null
  where m.deleted_at is null
    and m.saved = false
    and m.retention is distinct from 'never'
    and (
      (
        m.retention = 'after_viewing'
        and exists (
          select 1 from public.message_receipts r
          where r.message_id = m.id
            and r.user_id <> m.sender_id
            and r.viewed_at is not null
        )
      )
      or (
        m.retention = '24h_after_view'
        and exists (
          select 1 from public.message_receipts r
          where r.message_id = m.id
            and r.user_id <> m.sender_id
            and r.viewed_at is not null
            and r.viewed_at < now() - interval '24 hours'
        )
      )
      or (
        m.retention = '7d_after_view'
        and exists (
          select 1 from public.message_receipts r
          where r.message_id = m.id
            and r.user_id <> m.sender_id
            and r.viewed_at is not null
            and r.viewed_at < now() - interval '7 days'
        )
      )
      or (
        m.retention in ('after_viewing', '24h_after_view', '7d_after_view')
        and m.created_at < now() - interval '31 days'
      )
    );
  get diagnostics deleted_messages = row_count;

  insert into public.notifications (user_id, kind, actor_id, dedupe_key)
  select x.uid, 'streak_expired', x.actor, 'streak_expired:' || s.user_a || ':' || s.user_b || ':' || to_char(s.expires_at, 'YYYYMMDDHH24')
  from public.streaks s
  cross join lateral (
    values (s.user_a, s.user_b), (s.user_b, s.user_a)
  ) as x(uid, actor)
  where s.status = 'active'
    and s.expires_at is not null
    and s.expires_at < now()
  on conflict (user_id, dedupe_key) do nothing;

  update public.streaks
  set count = 0,
      status = 'expired',
      last_snap_a_at = null,
      last_snap_b_at = null,
      current_period_start = null,
      expires_at = null,
      hourglass_at = null
  where status = 'active'
    and expires_at is not null
    and expires_at < now();
  get diagnostics expired_streaks = row_count;

  insert into public.notifications (user_id, kind, actor_id, dedupe_key)
  select x.uid, 'streak_hourglass', x.actor, 'streak_hourglass:' || s.user_a || ':' || s.user_b || ':' || to_char(s.expires_at, 'YYYYMMDDHH24')
  from public.streaks s
  cross join lateral (
    values (s.user_a, s.user_b), (s.user_b, s.user_a)
  ) as x(uid, actor)
  where s.status = 'active'
    and s.hourglass_at is not null
    and s.hourglass_at <= now()
    and s.expires_at is not null
    and s.expires_at > now()
  on conflict (user_id, dedupe_key) do nothing;
  get diagnostics hourglass_notices = row_count;

  return jsonb_build_object(
    'expired_deliveries', expired_deliveries,
    'purged_snaps', purged_snaps,
    'deleted_messages', deleted_messages,
    'expired_streaks', expired_streaks,
    'hourglass_notices', hourglass_notices
  );
end;
$$;

create or replace function public.run_expiry_jobs()
returns jsonb
language sql
security definer
set search_path = private, public, pg_temp
as $$
  select private.run_expiry_jobs();
$$;

revoke all on function private.apply_flash_streak(uuid, uuid) from public, anon, authenticated;
revoke all on function private.tg_delivery_apply_streak() from public, anon, authenticated;
revoke all on function private.run_expiry_jobs() from public, anon;
grant execute on function private.run_expiry_jobs() to authenticated;
revoke all on function public.run_expiry_jobs() from public, anon;
grant execute on function public.run_expiry_jobs() to authenticated, service_role;

-- Realtime: full row images so RLS can filter updates/deletes.
alter table public.messages replica identity full;
alter table public.snap_deliveries replica identity full;
alter table public.friendships replica identity full;
alter table public.streaks replica identity full;
alter table public.notifications replica identity full;
alter table public.conversations replica identity full;
alter table public.story_items replica identity full;
alter table public.story_views replica identity full;
alter table public.message_receipts replica identity full;

do $$
declare
  t text;
begin
  foreach t in array array[
    'messages', 'snap_deliveries', 'friendships', 'streaks',
    'notifications', 'conversations', 'story_items', 'story_views',
    'message_receipts'
  ]
  loop
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime'
        and schemaname = 'public'
        and tablename = t
    ) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end;
$$;

-- pg_cron is listed on this project but may be installable only on some plans.
do $$
begin
  create extension if not exists pg_cron with schema extensions;
  perform cron.unschedule(jobid)
  from cron.job
  where jobname = 'sf-expiry-jobs';
  perform cron.schedule('sf-expiry-jobs', '*/15 * * * *', $cron$select private.run_expiry_jobs()$cron$);
exception
  when others then
    raise notice 'pg_cron not enabled: %', sqlerrm;
end;
$$;
