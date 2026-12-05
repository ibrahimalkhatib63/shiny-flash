-- "Keep Snaps in Chat for 24 hours": opened flashes in a conversation with
-- keep_snaps_in_chat survive 24h after open instead of 10 minutes.
do $$
declare
  def text;
  needle text := $n$and d.opened_at < now() - interval '10 minutes'$n$;
  repl text := $r$and d.opened_at < now() - case when exists (select 1 from public.conversations c where c.id = d.conversation_id and c.keep_snaps_in_chat) then interval '24 hours' else interval '10 minutes' end$r$;
begin
  select pg_get_functiondef('private.run_expiry_jobs()'::regprocedure) into def;
  if position(needle in def) > 0 then
    execute replace(def, needle, repl);
  end if;
end;
$$;
