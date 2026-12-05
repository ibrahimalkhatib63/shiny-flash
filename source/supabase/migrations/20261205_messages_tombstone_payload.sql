alter table public.messages drop constraint messages_payload;

alter table public.messages add constraint messages_payload check (
  deleted_at is not null
  or (kind = 'text' and body is not null)
  or (kind = 'sticker' and body is not null)
  or (kind = 'snap' and snap_id is not null)
  or (kind = 'system')
);
