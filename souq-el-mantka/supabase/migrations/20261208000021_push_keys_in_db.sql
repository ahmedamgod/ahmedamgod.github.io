-- Web Push keys live in the private souq_meta schema (the GitHub token can't manage
-- Edge Function secrets). The database sends the VAPID key pair with each relay call,
-- so the send-push function holds no secrets of its own. Idempotent.
alter table souq_meta.push_config add column if not exists vapid_public text;
alter table souq_meta.push_config add column if not exists vapid_private text;

create or replace function public.push_status()
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'vapid_public', (select value ->> 'vapid_public' from public.app_settings where key = 'push'),
    'pg_net', exists (select 1 from pg_extension where extname = 'pg_net'),
    'configured', exists (select 1 from souq_meta.push_config where vapid_private is not null),
    'my_devices', (select count(*) from public.push_tokens where user_id = auth.uid() and p256dh is not null))
$$;

create or replace function public.tg_notification_push()
returns trigger language plpgsql security definer set search_path = public as $$
declare c souq_meta.push_config; v_subs jsonb; v_urgent boolean;
begin
  if not exists (select 1 from public.push_tokens where user_id = new.user_id and p256dh is not null) then return null; end if;
  if not exists (select 1 from pg_extension where extname = 'pg_net') then return null; end if;
  select * into c from souq_meta.push_config where id = 1;
  if c.vapid_private is null or c.vapid_public is null then return null; end if;
  select jsonb_agg(jsonb_build_object('id', id, 'endpoint', token, 'p256dh', p256dh, 'auth', auth))
    into v_subs from public.push_tokens where user_id = new.user_id and p256dh is not null;
  v_urgent := new.priority = 'critical'
    or new.type in ('new_order', 'order_reminder', 'confirm_in_app', 'order_escalated_merchant', 'courier_assigned', 'receipt_disputed', 'push_test');
  begin
    execute 'select net.http_post(url := $1, body := $2, headers := $3, timeout_milliseconds := 8000)'
      using c.function_url,
            jsonb_build_object('notification_id', new.id, 'subs', v_subs,
              'vapid', jsonb_build_object('public', c.vapid_public, 'private', c.vapid_private),
              'msg', jsonb_build_object('title', new.title, 'body', new.body, 'url', public.push_url(new),
                     'tag', coalesce('order-' || new.order_id, 'n-' || new.id), 'urgent', v_urgent, 'type', new.type)),
            jsonb_build_object('Content-Type', 'application/json');
    update public.push_tokens set last_push_at = now() where user_id = new.user_id and p256dh is not null;
  exception when others then
    raise warning 'push relay failed: %', sqlerrm;   -- never block the notification itself
  end;
  return null;
end $$;
revoke all on function public.tg_notification_push() from public, anon, authenticated;
