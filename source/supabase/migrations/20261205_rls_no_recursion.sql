-- Break the RLS cycle between snaps and snap_deliveries.
-- snaps_recipient_read reads snap_deliveries; the delivery policies used to
-- read snaps under RLS, which re-entered the snaps policies (42P17).

create or replace function private.snap_author_id(sid uuid)
returns uuid
language sql
stable
security definer
set search_path = public
as $$
  select s.author_id from public.snaps s where s.id = sid
$$;

revoke all on function private.snap_author_id(uuid) from public, anon;
grant execute on function private.snap_author_id(uuid) to authenticated, service_role;

drop policy if exists snap_deliveries_recipient_read on public.snap_deliveries;
create policy snap_deliveries_recipient_read on public.snap_deliveries
  for select using (
    recipient_id = (select auth.uid())
    or private.snap_author_id(snap_id) = (select auth.uid())
  );

drop policy if exists snap_deliveries_author_insert on public.snap_deliveries;
create policy snap_deliveries_author_insert on public.snap_deliveries
  for insert with check (
    private.snap_author_id(snap_id) = (select auth.uid())
    and private.can_exchange((select auth.uid()), recipient_id)
    and private.is_member(conversation_id, (select auth.uid()))
    and private.is_member(conversation_id, recipient_id)
  );

drop policy if exists snap_deliveries_recipient_update on public.snap_deliveries;
create policy snap_deliveries_recipient_update on public.snap_deliveries
  for update using (
    recipient_id = (select auth.uid())
    or private.snap_author_id(snap_id) = (select auth.uid())
  ) with check (
    recipient_id = (select auth.uid())
    or private.snap_author_id(snap_id) = (select auth.uid())
  );
