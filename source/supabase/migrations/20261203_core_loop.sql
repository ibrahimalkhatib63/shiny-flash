-- Shiny Flash: first migration (Postgres / Supabase).
-- Clean-room schema for a camera-first ephemeral messenger
-- (core loop: snaps, chat, stories, friends, memories-lite).
-- This is NOT Snapchat's private schema. Access: RLS on every table.

create extension if not exists pg_trgm;
create extension if not exists pgcrypto;

create or replace function set_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- Profiles
-- ---------------------------------------------------------------------------
create table profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  username text unique not null check (username ~ '^[a-z0-9._]{3,16}$'),
  display_name text not null check (char_length(display_name) between 1 and 30),
  birthday date not null check (birthday <= current_date - interval '13 years'),
  locale text not null default 'en',
  avatar_path text,
  qr_token uuid unique not null default gen_random_uuid(),
  story_privacy text not null default 'friends'
    check (story_privacy in ('friends','custom','public')),
  who_can_contact text not null default 'everyone'
    check (who_can_contact in ('everyone','friends')),
  who_can_add_me text not null default 'everyone'
    check (who_can_add_me in ('everyone','friends_of_friends','nobody')),
  auto_save_story boolean not null default false,
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on profiles using gin (username gin_trgm_ops);
create index on profiles using gin (display_name gin_trgm_ops);
create trigger profiles_updated_at before update on profiles
  for each row execute function set_updated_at();

-- One row per pair, user_a < user_b. Requester records direction of the last add.
create table friendships (
  id uuid primary key default gen_random_uuid(),
  user_a uuid not null references profiles(id) on delete cascade,
  user_b uuid not null references profiles(id) on delete cascade,
  requester_id uuid not null references profiles(id) on delete cascade,
  status text not null default 'pending'
    check (status in ('pending','accepted','blocked')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint friendships_ordered_pair check (user_a < user_b),
  constraint friendships_requester_in_pair check (requester_id in (user_a, user_b)),
  unique (user_a, user_b)
);
create index on friendships (user_b, status);
create index on friendships (requester_id, status);
create trigger friendships_updated_at before update on friendships
  for each row execute function set_updated_at();

create table friend_lists (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references profiles(id) on delete cascade,
  emoji text not null default '🙂',
  name text not null check (char_length(name) between 1 and 40),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on friend_lists (owner_id);
create trigger friend_lists_updated_at before update on friend_lists
  for each row execute function set_updated_at();

create table friend_list_members (
  list_id uuid not null references friend_lists(id) on delete cascade,
  user_id uuid not null references profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (list_id, user_id)
);
create index on friend_list_members (user_id);

-- Recency / volume for Chat sort and Best Friends (cap 8 in the API).
create table friendship_stats (
  user_a uuid not null references profiles(id) on delete cascade,
  user_b uuid not null references profiles(id) on delete cascade,
  last_interaction_at timestamptz not null default now(),
  snaps_exchanged_30d int not null default 0,
  chats_exchanged_30d int not null default 0,
  primary key (user_a, user_b),
  constraint friendship_stats_ordered check (user_a < user_b)
);

-- ---------------------------------------------------------------------------
-- Conversations and chat
-- ---------------------------------------------------------------------------
create table conversations (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('direct','group')),
  title text,
  created_by uuid not null references profiles(id) on delete restrict,
  -- For direct chats: least_uuid || ':' || greatest_uuid, so a pair is unique.
  direct_key text unique,
  chat_delete_after text not null default '24h_after_view'
    check (chat_delete_after in ('after_viewing','24h_after_view','7d_after_view','never')),
  keep_snaps_in_chat boolean not null default false,
  last_message_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint direct_has_key check (
    (kind = 'direct' and direct_key is not null) or
    (kind = 'group' and direct_key is null)
  ),
  -- Help: Keep Snaps in Chat is only offered when chats are not "after viewing".
  constraint keep_snaps_needs_retention check (
    keep_snaps_in_chat = false or chat_delete_after <> 'after_viewing'
  )
);
create index on conversations (last_message_at desc);
create trigger conversations_updated_at before update on conversations
  for each row execute function set_updated_at();

create table conversation_members (
  conversation_id uuid not null references conversations(id) on delete cascade,
  user_id uuid not null references profiles(id) on delete cascade,
  role text not null default 'member'
    check (role in ('owner','admin','member')),
  last_read_at timestamptz,
  muted boolean not null default false,
  joined_at timestamptz not null default now(),
  left_at timestamptz,
  primary key (conversation_id, user_id)
);
create index on conversation_members (user_id) where left_at is null;

-- ---------------------------------------------------------------------------
-- Snaps (media unit) and per-recipient deliveries
-- ---------------------------------------------------------------------------
create table snaps (
  id uuid primary key default gen_random_uuid(),
  author_id uuid not null references profiles(id) on delete cascade,
  kind text not null check (kind in ('photo','video')),
  media_path text,
  poster_path text,
  duration_ms int check (duration_ms is null or duration_ms > 0),
  has_audio boolean not null default false,
  -- null = unlimited view; otherwise 1-10 seconds (public help).
  view_seconds int check (view_seconds is null or view_seconds between 1 and 10),
  width int, height int, byte_size int,
  source text not null default 'camera'
    check (source in ('camera','camera_roll','memory')),
  overlay jsonb not null default '{}',
  status text not null default 'uploading'
    check (status in ('uploading','ready','purged')),
  purged_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on snaps (author_id, created_at desc);
create trigger snaps_updated_at before update on snaps
  for each row execute function set_updated_at();

create table snap_deliveries (
  id uuid primary key default gen_random_uuid(),
  snap_id uuid not null references snaps(id) on delete cascade,
  conversation_id uuid not null references conversations(id) on delete cascade,
  recipient_id uuid not null references profiles(id) on delete cascade,
  status text not null default 'pending'
    check (status in ('pending','delivered','opened','expired','failed')),
  delivered_at timestamptz,
  opened_at timestamptz,
  -- Unopened Snaps expire after 31 days (public help).
  expires_at timestamptz not null default (now() + interval '31 days'),
  replay_used boolean not null default false,
  screenshot_at timestamptz,
  saved_in_chat boolean not null default false,
  -- When Keep Snaps in Chat is on: typically opened_at + 24h.
  keep_until timestamptz,
  sender_deleted_at timestamptz,
  created_at timestamptz not null default now(),
  unique (snap_id, recipient_id)
);
create index on snap_deliveries (recipient_id, status, created_at desc);
create index on snap_deliveries (conversation_id, created_at desc);
create index on snap_deliveries (expires_at) where status in ('pending','delivered');
create index on snap_deliveries (keep_until) where keep_until is not null and status = 'opened';

create table messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references conversations(id) on delete cascade,
  sender_id uuid not null references profiles(id) on delete cascade,
  client_id text not null,
  kind text not null check (kind in ('text','sticker','snap','system')),
  body text check (body is null or char_length(body) <= 2000),
  snap_id uuid references snaps(id) on delete set null,
  -- Snapshot of conversation.chat_delete_after at send time (help: later
  -- setting changes do not rewrite older messages).
  retention text not null
    check (retention in ('after_viewing','24h_after_view','7d_after_view','never')),
  saved boolean not null default false,
  saved_at timestamptz,
  saved_by uuid references profiles(id) on delete set null,
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  unique (sender_id, client_id),
  constraint messages_payload check (
    (kind = 'text' and body is not null) or
    (kind = 'sticker' and body is not null) or
    (kind = 'snap' and snap_id is not null) or
    (kind = 'system')
  )
);
create index on messages (conversation_id, created_at desc);
create index on messages (snap_id) where snap_id is not null;

create table message_receipts (
  message_id uuid not null references messages(id) on delete cascade,
  user_id uuid not null references profiles(id) on delete cascade,
  viewed_at timestamptz,
  created_at timestamptz not null default now(),
  primary key (message_id, user_id)
);
create index on message_receipts (user_id, viewed_at);

-- ---------------------------------------------------------------------------
-- Stories
-- ---------------------------------------------------------------------------
create table stories (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references profiles(id) on delete cascade,
  kind text not null check (kind in ('my_story','private','shared')),
  title text,
  privacy text not null default 'friends'
    check (privacy in ('friends','custom','public')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
-- One default "My Story" per profile (created by trigger below).
create unique index stories_one_my_story on stories (owner_id) where kind = 'my_story';
create index on stories (owner_id, kind);
create trigger stories_updated_at before update on stories
  for each row execute function set_updated_at();

create table story_items (
  id uuid primary key default gen_random_uuid(),
  story_id uuid not null references stories(id) on delete cascade,
  snap_id uuid not null references snaps(id) on delete cascade,
  author_id uuid not null references profiles(id) on delete cascade,
  posted_at timestamptz not null default now(),
  expires_at timestamptz not null,
  -- Privacy is frozen at send time (public help).
  privacy_snapshot text not null
    check (privacy_snapshot in ('friends','custom','public')),
  deleted_at timestamptz
);
create index on story_items (story_id, posted_at);
create index on story_items (author_id, posted_at desc);
create index on story_items (expires_at) where deleted_at is null;

create table story_views (
  story_item_id uuid not null references story_items(id) on delete cascade,
  viewer_id uuid not null references profiles(id) on delete cascade,
  viewed_at timestamptz not null default now(),
  screenshot_at timestamptz,
  primary key (story_item_id, viewer_id)
);
create index on story_views (viewer_id, viewed_at desc);

-- Custom / private / shared audience. "allow" = can view; contributors post too.
create table story_audience (
  story_id uuid not null references stories(id) on delete cascade,
  user_id uuid not null references profiles(id) on delete cascade,
  effect text not null default 'allow' check (effect in ('allow','deny')),
  role text not null default 'viewer' check (role in ('viewer','contributor')),
  created_at timestamptz not null default now(),
  primary key (story_id, user_id)
);
create index on story_audience (user_id);

-- ---------------------------------------------------------------------------
-- Streaks (photo/video Snaps only; text Chat does not count)
-- ---------------------------------------------------------------------------
create table streaks (
  user_a uuid not null references profiles(id) on delete cascade,
  user_b uuid not null references profiles(id) on delete cascade,
  count int not null default 0 check (count >= 0),
  last_snap_a_at timestamptz,
  last_snap_b_at timestamptz,
  current_period_start timestamptz,
  expires_at timestamptz,
  -- Hourglass window: guess (not published). Jobs treat hourglass_at as the
  -- time to warn; default is expires_at - 4 hours when a period is opened.
  hourglass_at timestamptz,
  status text not null default 'inactive'
    check (status in ('inactive','active','expired')),
  updated_at timestamptz not null default now(),
  primary key (user_a, user_b),
  constraint streaks_ordered_pair check (user_a < user_b)
);
create index on streaks (expires_at) where status = 'active';
create trigger streaks_updated_at before update on streaks
  for each row execute function set_updated_at();

-- ---------------------------------------------------------------------------
-- Memories-lite (owner-only archive)
-- ---------------------------------------------------------------------------
create table memories (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references profiles(id) on delete cascade,
  snap_id uuid not null references snaps(id) on delete cascade,
  taken_at timestamptz not null,
  source text not null
    check (source in ('capture_save','story_auto','story_manual','imported')),
  vaulted boolean not null default false,
  created_at timestamptz not null default now(),
  unique (owner_id, snap_id)
);
create index on memories (owner_id, taken_at desc);

create table notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references profiles(id) on delete cascade,
  kind text not null check (kind in (
    'friend_request','friend_accepted',
    'snap_opened','snap_screenshot',
    'chat_message','story_view','story_screenshot',
    'streak_hourglass','streak_expired'
  )),
  actor_id uuid references profiles(id) on delete set null,
  snap_id uuid references snaps(id) on delete set null,
  story_item_id uuid references story_items(id) on delete set null,
  friendship_id uuid references friendships(id) on delete set null,
  message_id uuid references messages(id) on delete set null,
  dedupe_key text not null,
  read_at timestamptz,
  created_at timestamptz not null default now(),
  unique (user_id, dedupe_key)
);
create index on notifications (user_id, created_at desc) where read_at is null;

create table reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid not null references profiles(id) on delete cascade,
  subject_user_id uuid references profiles(id) on delete set null,
  snap_id uuid references snaps(id) on delete set null,
  message_id uuid references messages(id) on delete set null,
  story_item_id uuid references story_items(id) on delete set null,
  reason text not null check (char_length(reason) between 1 and 500),
  status text not null default 'open' check (status in ('open','reviewed','actioned')),
  created_at timestamptz not null default now(),
  constraint reports_has_subject check (
    num_nonnulls(subject_user_id, snap_id, message_id, story_item_id) >= 1
  )
);
create index on reports (status, created_at);

-- ---------------------------------------------------------------------------
-- Helpers (security definer so RLS policies can call them)
-- ---------------------------------------------------------------------------
create or replace function pair_low(a uuid, b uuid) returns uuid
language sql immutable as $$ select least(a,b) $$;

create or replace function pair_high(a uuid, b uuid) returns uuid
language sql immutable as $$ select greatest(a,b) $$;

create or replace function are_friends(a uuid, b uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from friendships f
    where f.user_a = least(a,b) and f.user_b = greatest(a,b)
      and f.status = 'accepted'
  );
$$;

create or replace function is_blocked(a uuid, b uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from friendships f
    where f.user_a = least(a,b) and f.user_b = greatest(a,b)
      and f.status = 'blocked'
  );
$$;

-- A row exists and is not blocked: pending or accepted. Used to allow
-- sending a Snap before the other person has accepted (pending icon).
create or replace function can_exchange(a uuid, b uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from friendships f
    where f.user_a = least(a,b) and f.user_b = greatest(a,b)
      and f.status in ('pending','accepted')
  )
  and not is_blocked(a,b);
$$;

create or replace function is_member(conv uuid, uid uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from conversation_members m
    where m.conversation_id = conv and m.user_id = uid and m.left_at is null
  );
$$;

create or replace function can_view_delivery(d snap_deliveries)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  -- Unopened: recipient or author can fetch media until expiry.
  -- Opened: only if saved in Chat or Keep Snaps in Chat is still within keep_until.
  -- Replay issues a one-off signed URL in the API (service role), not via this helper.
  select
    d.sender_deleted_at is null
    and exists (select 1 from snaps s where s.id = d.snap_id and s.status = 'ready')
    and (
      d.recipient_id = auth.uid()
      or exists (select 1 from snaps s where s.id = d.snap_id and s.author_id = auth.uid())
    )
    and (
      (d.status in ('pending','delivered') and d.expires_at > now())
      or (d.status = 'opened' and d.saved_in_chat)
      or (d.status = 'opened' and d.keep_until is not null and d.keep_until > now())
    );
$$;

create or replace function can_see_story_item(it story_items)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select
    it.deleted_at is null
    and it.expires_at > now()
    and exists (select 1 from snaps s where s.id = it.snap_id and s.status = 'ready')
    and not is_blocked(it.author_id, auth.uid())
    and (
      it.author_id = auth.uid()
      or it.privacy_snapshot = 'public'
      or (it.privacy_snapshot = 'friends' and are_friends(it.author_id, auth.uid()))
      or (
        it.privacy_snapshot = 'custom'
        and exists (
          select 1 from story_audience a
          where a.story_id = it.story_id and a.user_id = auth.uid() and a.effect = 'allow'
        )
      )
    );
$$;

-- Default My Story row for every new profile.
create or replace function create_default_story()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into stories (owner_id, kind, privacy)
  values (new.id, 'my_story', coalesce(new.story_privacy, 'friends'));
  return new;
end;
$$;
create trigger profiles_default_story after insert on profiles
  for each row execute function create_default_story();

-- ---------------------------------------------------------------------------
-- Row Level Security
-- ---------------------------------------------------------------------------
alter table profiles enable row level security;
alter table friendships enable row level security;
alter table friend_lists enable row level security;
alter table friend_list_members enable row level security;
alter table friendship_stats enable row level security;
alter table conversations enable row level security;
alter table conversation_members enable row level security;
alter table snaps enable row level security;
alter table snap_deliveries enable row level security;
alter table messages enable row level security;
alter table message_receipts enable row level security;
alter table stories enable row level security;
alter table story_items enable row level security;
alter table story_views enable row level security;
alter table story_audience enable row level security;
alter table streaks enable row level security;
alter table memories enable row level security;
alter table notifications enable row level security;
alter table reports enable row level security;

-- Profiles: self full access; others can read a thin public card unless blocked.
create policy profiles_self_all on profiles
  for all using (id = auth.uid()) with check (id = auth.uid());
create policy profiles_read_others on profiles
  for select using (deleted_at is null and not is_blocked(id, auth.uid()));

-- Friendships: either party can read; insert as requester; updates via
-- the parties (accept / block). Ignore = delete of a pending row by the
-- non-requester, handled in the API with the same policy.
create policy friendships_read on friendships
  for select using (auth.uid() in (user_a, user_b));
create policy friendships_insert on friendships
  for insert with check (requester_id = auth.uid() and auth.uid() in (user_a, user_b));
create policy friendships_update on friendships
  for update using (auth.uid() in (user_a, user_b))
  with check (auth.uid() in (user_a, user_b));
create policy friendships_delete on friendships
  for delete using (auth.uid() in (user_a, user_b));

create policy friend_lists_own on friend_lists
  for all using (owner_id = auth.uid()) with check (owner_id = auth.uid());
create policy friend_list_members_own on friend_list_members
  for all using (
    exists (select 1 from friend_lists l where l.id = list_id and l.owner_id = auth.uid())
  ) with check (
    exists (select 1 from friend_lists l where l.id = list_id and l.owner_id = auth.uid())
  );

create policy friendship_stats_read on friendship_stats
  for select using (auth.uid() in (user_a, user_b));
-- Writes go through service-role jobs / triggers.

create policy conversations_member_read on conversations
  for select using (is_member(id, auth.uid()));
create policy conversations_insert on conversations
  for insert with check (created_by = auth.uid());
create policy conversations_update on conversations
  for update using (is_member(id, auth.uid()))
  with check (is_member(id, auth.uid()));

create policy conversation_members_read on conversation_members
  for select using (is_member(conversation_id, auth.uid()) or user_id = auth.uid());
create policy conversation_members_self on conversation_members
  for insert with check (user_id = auth.uid());
create policy conversation_members_update_self on conversation_members
  for update using (user_id = auth.uid()) with check (user_id = auth.uid());

-- Group creation (adding the other members) and streak / expiry / purge
-- run with the service role, which bypasses RLS.

create policy snaps_author on snaps
  for all using (author_id = auth.uid()) with check (author_id = auth.uid());
create policy snaps_recipient_read on snaps
  for select using (
    status = 'ready' and exists (
      select 1 from snap_deliveries d
      where d.snap_id = snaps.id and can_view_delivery(d)
    )
    or exists (
      select 1 from story_items i
      where i.snap_id = snaps.id and can_see_story_item(i)
    )
  );

create policy snap_deliveries_recipient_read on snap_deliveries
  for select using (recipient_id = auth.uid() or exists (
    select 1 from snaps s where s.id = snap_id and s.author_id = auth.uid()
  ));
create policy snap_deliveries_author_insert on snap_deliveries
  for insert with check (
    exists (select 1 from snaps s where s.id = snap_id and s.author_id = auth.uid())
    and can_exchange(auth.uid(), recipient_id)
    and is_member(conversation_id, auth.uid())
    and is_member(conversation_id, recipient_id)
  );
create policy snap_deliveries_recipient_update on snap_deliveries
  for update using (recipient_id = auth.uid() or exists (
    select 1 from snaps s where s.id = snap_id and s.author_id = auth.uid()
  )) with check (recipient_id = auth.uid() or exists (
    select 1 from snaps s where s.id = snap_id and s.author_id = auth.uid()
  ));

create policy messages_member_read on messages
  for select using (is_member(conversation_id, auth.uid()));
create policy messages_send on messages
  for insert with check (
    sender_id = auth.uid() and is_member(conversation_id, auth.uid())
  );
create policy messages_update on messages
  for update to authenticated
  using (is_member(conversation_id, (select auth.uid())))
  with check (is_member(conversation_id, (select auth.uid())));
-- Save toggle is allowed to any member. Soft-delete of body is also checked
-- in the app: only the sender should set deleted_at.

create policy message_receipts_read on message_receipts
  for select using (
    user_id = auth.uid() or exists (
      select 1 from messages m
      where m.id = message_id and is_member(m.conversation_id, auth.uid())
    )
  );
create policy message_receipts_own on message_receipts
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());

create policy stories_read on stories
  for select using (
    owner_id = auth.uid()
    or exists (
      select 1 from story_items i
      where i.story_id = stories.id and can_see_story_item(i)
    )
  );
create policy stories_own on stories
  for all using (owner_id = auth.uid()) with check (owner_id = auth.uid());

create policy story_items_read on story_items
  for select using (can_see_story_item(story_items));
create policy story_items_insert on story_items
  for insert with check (
    author_id = auth.uid()
    and exists (
      select 1 from stories s
      where s.id = story_id
        and (
          s.owner_id = auth.uid()
          or exists (
            select 1 from story_audience a
            where a.story_id = s.id and a.user_id = auth.uid()
              and a.role = 'contributor' and a.effect = 'allow'
          )
        )
    )
  );
create policy story_items_update on story_items
  for update using (author_id = auth.uid()) with check (author_id = auth.uid());

create policy story_views_read on story_views
  for select using (
    viewer_id = auth.uid()
    or exists (
      select 1 from story_items i
      where i.id = story_item_id and i.author_id = auth.uid()
    )
  );
create policy story_views_insert on story_views
  for insert with check (
    viewer_id = auth.uid()
    and exists (
      select 1 from story_items i
      where i.id = story_item_id and can_see_story_item(i)
    )
  );
create policy story_views_update on story_views
  for update using (viewer_id = auth.uid()) with check (viewer_id = auth.uid());

create policy story_audience_read on story_audience
  for select using (
    user_id = auth.uid()
    or exists (select 1 from stories s where s.id = story_id and s.owner_id = auth.uid())
  );
create policy story_audience_own on story_audience
  for all using (
    exists (select 1 from stories s where s.id = story_id and s.owner_id = auth.uid())
  ) with check (
    exists (select 1 from stories s where s.id = story_id and s.owner_id = auth.uid())
  );

create policy streaks_read on streaks
  for select using (auth.uid() in (user_a, user_b));
-- Inserts / ticks run with the service role.

create policy memories_own on memories
  for all using (owner_id = auth.uid()) with check (owner_id = auth.uid());

create policy notifications_own on notifications
  for select using (user_id = auth.uid());
create policy notifications_update on notifications
  for update using (user_id = auth.uid()) with check (user_id = auth.uid());
-- Inserts from notify.fanout use the service role.

create policy reports_insert on reports
  for insert with check (reporter_id = auth.uid());
create policy reports_read_own on reports
  for select using (reporter_id = auth.uid());

-- Streak increments, retention/expiry, media purge, notification fan-out,
-- friendship_stats, and adding the other members of a new group conversation
-- run in server-side jobs / RPCs with the service role (bypasses RLS).


-- ---------------------------------------------------------------------------
-- Auth: create a profile (and its default My Day) when a user signs up.
-- ---------------------------------------------------------------------------
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  uname text;
begin
  uname := lower(coalesce(nullif(new.raw_user_meta_data->>'username', ''),
                           'u' || substr(replace(new.id::text, '-', ''), 1, 15)));
  uname := regexp_replace(uname, '[^a-z0-9._]', '', 'g');
  if char_length(uname) < 3 then
    uname := 'u' || substr(replace(new.id::text, '-', ''), 1, 15);
  end if;
  if char_length(uname) > 16 then
    uname := substr(uname, 1, 16);
  end if;

  insert into public.profiles (id, username, display_name, birthday, locale)
  values (
    new.id,
    uname,
    left(coalesce(nullif(new.raw_user_meta_data->>'display_name', ''), uname), 30),
    coalesce(nullif(new.raw_user_meta_data->>'birthday', '')::date, (current_date - interval '18 years')::date),
    coalesce(nullif(new.raw_user_meta_data->>'locale', ''), 'ar')
  );
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Lock down SECURITY DEFINER helpers (do not leave EXECUTE to PUBLIC).
revoke all on function public.are_friends(uuid, uuid) from public;
revoke all on function public.is_blocked(uuid, uuid) from public;
revoke all on function public.can_exchange(uuid, uuid) from public;
revoke all on function public.is_member(uuid, uuid) from public;
revoke all on function public.can_view_delivery(public.snap_deliveries) from public;
revoke all on function public.can_see_story_item(public.story_items) from public;
revoke all on function public.create_default_story() from public;
revoke all on function public.handle_new_user() from public;

grant execute on function public.are_friends(uuid, uuid) to authenticated;
grant execute on function public.is_blocked(uuid, uuid) to authenticated;
grant execute on function public.can_exchange(uuid, uuid) to authenticated;
grant execute on function public.is_member(uuid, uuid) to authenticated;
grant execute on function public.can_view_delivery(public.snap_deliveries) to authenticated;
grant execute on function public.can_see_story_item(public.story_items) to authenticated;

grant usage on schema public to anon, authenticated;
grant select, insert, update, delete on all tables in schema public to authenticated;
grant usage, select on all sequences in schema public to authenticated;
