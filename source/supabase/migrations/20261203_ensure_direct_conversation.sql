-- Authenticated helper: create or return a direct thread and both members.
-- conversation_members insert is otherwise self-only (other member needs a
-- definer function). Not callable by anon.

create or replace function public.ensure_direct_conversation(other uuid)
returns uuid
language plpgsql
security definer
set search_path = public, private
as $$
declare
  me uuid := auth.uid();
  conv uuid;
  key text;
begin
  if me is null or other is null or me = other then
    raise exception 'invalid conversation';
  end if;
  if not private.can_exchange(me, other) then
    raise exception 'not allowed';
  end if;

  key := least(me, other)::text || ':' || greatest(me, other)::text;

  select c.id into conv
  from conversations c
  where c.direct_key = key;

  if conv is not null then
    insert into conversation_members (conversation_id, user_id, role)
    values (conv, me, 'member'), (conv, other, 'member')
    on conflict do nothing;
    return conv;
  end if;

  insert into conversations (kind, created_by, direct_key)
  values ('direct', me, key)
  returning id into conv;

  insert into conversation_members (conversation_id, user_id, role)
  values (conv, me, 'owner'), (conv, other, 'member')
  on conflict do nothing;

  return conv;
end;
$$;

revoke all on function public.ensure_direct_conversation(uuid) from public, anon;
grant execute on function public.ensure_direct_conversation(uuid) to authenticated;
