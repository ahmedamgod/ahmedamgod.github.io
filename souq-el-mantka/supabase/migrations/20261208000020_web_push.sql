-- Phone notifications even when the app is closed (Web Push).
-- A device that turned notifications on is saved in push_tokens (endpoint + keys).
-- Every new row in notifications for that user is relayed, after the transaction
-- commits, through pg_net to the Edge Function "send-push", which signs it with the
-- VAPID key and hands it to the phone's push service (Google / Apple / Mozilla).
-- New orders, reminders and escalations for the shop are "urgent": they stay on
-- screen until tapped and vibrate long.
-- The private config (function URL + shared secret) lives in souq_meta, which the
-- app can't read; the workflow fills it once (keys are generated on GitHub).
-- Without pg_net or config the trigger does nothing, so nothing else can break.
-- Idempotent.

do $$ begin
  create extension if not exists pg_net;
exception when others then raise notice 'pg_net unavailable (%), push disabled', sqlerrm;
end $$;

alter table public.push_tokens add column if not exists p256dh text;
alter table public.push_tokens add column if not exists auth text;
alter table public.push_tokens add column if not exists user_agent text;
alter table public.push_tokens add column if not exists last_seen_at timestamptz not null default now();
alter table public.push_tokens add column if not exists last_push_at timestamptz;
create index if not exists push_tokens_user_idx on public.push_tokens(user_id);

create schema if not exists souq_meta;
revoke all on schema souq_meta from public, anon, authenticated;
create table if not exists souq_meta.push_config (
  id          int primary key default 1 check (id = 1),
  function_url text not null,
  hook_secret  text,
  updated_at   timestamptz not null default now()
);
insert into souq_meta.push_config(id, function_url)
values (1, 'https://icwdjjnhmjcmurbudyml.supabase.co/functions/v1/send-push')
on conflict (id) do nothing;

-- this device: save / refresh its push subscription for the signed-in user
-- (a shared phone that switched accounts moves to the new user)
create or replace function public.register_push(p_endpoint text, p_p256dh text, p_auth text, p_user_agent text default null)
returns void language plpgsql security definer set search_path = public as $$
declare v_uid uuid := public._require_user();
begin
  if coalesce(p_endpoint, '') !~ '^https://' or length(p_endpoint) > 1000
     or coalesce(p_p256dh, '') = '' or coalesce(p_auth, '') = '' then
    raise exception 'INVALID_SUBSCRIPTION';
  end if;
  -- at most 10 devices per user: drop the oldest
  delete from public.push_tokens where id in (
    select id from public.push_tokens where user_id = v_uid and token <> p_endpoint
     order by last_seen_at desc offset 9);
  insert into public.push_tokens(user_id, token, platform, p256dh, auth, user_agent, last_seen_at)
  values (v_uid, p_endpoint, 'web', p_p256dh, p_auth, left(p_user_agent, 300), now())
  on conflict (token) do update set user_id = v_uid, p256dh = excluded.p256dh, auth = excluded.auth,
    user_agent = excluded.user_agent, last_seen_at = now();
end $$;
grant execute on function public.register_push(text, text, text, text) to authenticated;

create or replace function public.unregister_push(p_endpoint text)
returns void language sql security definer set search_path = public as $$
  delete from public.push_tokens where token = p_endpoint and user_id = auth.uid()
$$;
grant execute on function public.unregister_push(text) to authenticated;

-- "try it": sends a notification to my own devices
create or replace function public.send_test_push()
returns int language plpgsql security definer set search_path = public as $$
declare v_uid uuid := public._require_user(); n int;
begin
  select count(*) into n from public.push_tokens where user_id = v_uid and p256dh is not null;
  perform public._notify(v_uid, 'push_test', '🔔 تجربة تنبيه سوق المنطقة',
    'لو شايف الرسالة دي والتطبيق مقفول يبقى التنبيهات شغالة ✓', null, 'critical',
    jsonb_build_object('title_en', 'Souq El Mantka test alert'));
  return n;
end $$;
grant execute on function public.send_test_push() to authenticated;

-- is push ready on the server? (public key is in app_settings 'push', readable by the app)
create or replace function public.push_status()
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'vapid_public', (select value ->> 'vapid_public' from public.app_settings where key = 'push'),
    'pg_net', exists (select 1 from pg_extension where extname = 'pg_net'),
    'configured', exists (select 1 from souq_meta.push_config where hook_secret is not null),
    'my_devices', (select count(*) from public.push_tokens where user_id = auth.uid() and p256dh is not null))
$$;
grant execute on function public.push_status() to authenticated;

-- where tapping the phone notification opens the app
create or replace function public.push_url(n public.notifications)
returns text language sql immutable as $$
  select case
    when n.type in ('new_order', 'order_reminder', 'confirm_in_app', 'order_escalated_merchant', 'post_comment') then '#/merchant/orders'
    when n.type = 'courier_assigned' then '#/courier'
    when n.type in ('order_escalated', 'order_supervisor_alert', 'escalation_assigned', 'escalation_resolved', 'prepay_waiting', 'prepay_reference')
      then '#/control' || coalesce('?order=' || n.order_id, '')
    when n.type in ('order_placed', 'order_status', 'order_eta', 'order_delayed', 'courier_on_way', 'courier_assigned_customer',
                    'confirm_receipt', 'order_prepay', 'prepay_required') and n.order_id is not null
      then '#/orders/' || n.order_id
    else '#/notifications'
  end
$$;

-- relay a new notification to the user's devices (after commit, via pg_net)
create or replace function public.tg_notification_push()
returns trigger language plpgsql security definer set search_path = public as $$
declare c souq_meta.push_config; v_subs jsonb; v_urgent boolean;
begin
  if not exists (select 1 from public.push_tokens where user_id = new.user_id and p256dh is not null) then return null; end if;
  if not exists (select 1 from pg_extension where extname = 'pg_net') then return null; end if;
  select * into c from souq_meta.push_config where id = 1;
  if c.hook_secret is null then return null; end if;
  select jsonb_agg(jsonb_build_object('id', id, 'endpoint', token, 'p256dh', p256dh, 'auth', auth))
    into v_subs from public.push_tokens where user_id = new.user_id and p256dh is not null;
  v_urgent := new.priority = 'critical'
    or new.type in ('new_order', 'order_reminder', 'confirm_in_app', 'order_escalated_merchant', 'courier_assigned', 'receipt_disputed', 'push_test');
  begin
    execute 'select net.http_post(url := $1, body := $2, headers := $3, timeout_milliseconds := 8000)'
      using c.function_url,
            jsonb_build_object('notification_id', new.id, 'subs', v_subs,
              'msg', jsonb_build_object('title', new.title, 'body', new.body, 'url', public.push_url(new),
                     'tag', coalesce('order-' || new.order_id, 'n-' || new.id), 'urgent', v_urgent, 'type', new.type)),
            jsonb_build_object('Content-Type', 'application/json', 'x-souq-secret', c.hook_secret);
    update public.push_tokens set last_push_at = now() where user_id = new.user_id and p256dh is not null;
  exception when others then
    raise warning 'push relay failed: %', sqlerrm;   -- never block the notification itself
  end;
  return null;
end $$;
revoke all on function public.tg_notification_push() from public, anon, authenticated;

drop trigger if exists notifications_push on public.notifications;
create trigger notifications_push after insert on public.notifications
  for each row execute function public.tg_notification_push();

-- the function answers {"gone":[ids]} for phones that uninstalled / turned notifications off;
-- clean those subscriptions up from pg_net's response log
create or replace function public.process_push_cleanup()
returns int language plpgsql security definer set search_path = public as $$
declare n int := 0;
begin
  if not exists (select 1 from pg_extension where extname = 'pg_net') then return 0; end if;
  execute $q$
    with gone as (
      select distinct (g.v)::bigint as id
        from net._http_response r
        cross join lateral jsonb_array_elements_text(r.content::jsonb -> 'gone') g(v)
       where r.created > now() - interval '30 minutes' and r.status_code = 200
         and r.content like '{"souq_push":%' and jsonb_typeof(r.content::jsonb -> 'gone') = 'array')
    delete from public.push_tokens t using gone where t.id = gone.id
  $q$;
  get diagnostics n = row_count;
  return n;
exception when others then
  raise warning 'push cleanup failed: %', sqlerrm;
  return 0;
end $$;
revoke all on function public.process_push_cleanup() from public, anon, authenticated;

do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule('souq-push-cleanup', '*/10 * * * *', 'select public.process_push_cleanup()');
  end if;
end $$;
