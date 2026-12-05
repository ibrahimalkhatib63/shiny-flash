-- Follow-up: address get_advisors security warnings after core_loop.

create schema if not exists extensions;
create schema if not exists private;

revoke all on schema private from public;
revoke all on schema private from anon;
grant usage on schema private to authenticated, postgres, service_role;
grant usage on schema extensions to postgres, authenticated, anon, service_role;

-- Move pg_trgm out of public (indexes keep working via the operator class).
alter extension pg_trgm set schema extensions;

-- Immutable / trigger helpers: pin search_path.
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create or replace function public.pair_low(a uuid, b uuid)
returns uuid
language sql
immutable
set search_path = public
as $$ select least(a,b) $$;

create or replace function public.pair_high(a uuid, b uuid)
returns uuid
language sql
immutable
set search_path = public
as $$ select greatest(a,b) $$;

-- Move SECURITY DEFINER helpers out of the exposed API schema.
-- Existing RLS policies keep working because they bind by function OID.
alter function public.are_friends(uuid, uuid) set schema private;
alter function public.is_blocked(uuid, uuid) set schema private;
alter function public.can_exchange(uuid, uuid) set schema private;
alter function public.is_member(uuid, uuid) set schema private;
alter function public.can_view_delivery(public.snap_deliveries) set schema private;
alter function public.can_see_story_item(public.story_items) set schema private;

alter function private.are_friends(uuid, uuid) set search_path = private, public;
alter function private.is_blocked(uuid, uuid) set search_path = private, public;
alter function private.can_exchange(uuid, uuid) set search_path = private, public;
alter function private.is_member(uuid, uuid) set search_path = private, public;
alter function private.can_view_delivery(public.snap_deliveries) set search_path = private, public;
alter function private.can_see_story_item(public.story_items) set search_path = private, public;

revoke all on function private.are_friends(uuid, uuid) from public, anon;
revoke all on function private.is_blocked(uuid, uuid) from public, anon;
revoke all on function private.can_exchange(uuid, uuid) from public, anon;
revoke all on function private.is_member(uuid, uuid) from public, anon;
revoke all on function private.can_view_delivery(public.snap_deliveries) from public, anon;
revoke all on function private.can_see_story_item(public.story_items) from public, anon;

grant execute on function private.are_friends(uuid, uuid) to authenticated;
grant execute on function private.is_blocked(uuid, uuid) to authenticated;
grant execute on function private.can_exchange(uuid, uuid) to authenticated;
grant execute on function private.is_member(uuid, uuid) to authenticated;
grant execute on function private.can_view_delivery(public.snap_deliveries) to authenticated;
grant execute on function private.can_see_story_item(public.story_items) to authenticated;

-- Trigger-only definer functions must not be callable over the Data API.
revoke all on function public.create_default_story() from public, anon, authenticated;
revoke all on function public.handle_new_user() from public, anon, authenticated;
