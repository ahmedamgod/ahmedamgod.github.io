-- Android app: loud alarm for new orders while the app is closed.
-- The app's background service can't use the web session (refreshing it there would
-- sign the user out of the app's web view), so each phone gets its own random key:
--   register_alarm_device()  (signed in)  -> key, stored here only as a sha256 hash
--   alarm_poll(key, after)   (no sign-in) -> the user's new notifications since `after`
-- The key reads nothing but the owner's own recent notifications. Idempotent.

create table if not exists public.alarm_devices (
  id           bigint generated always as identity primary key,
  user_id      uuid not null references public.profiles(id) on delete cascade,
  key_hash     text not null unique,
  label        text,
  created_at   timestamptz not null default now(),
  last_poll_at timestamptz
);
create index if not exists alarm_devices_user_idx on public.alarm_devices(user_id);
alter table public.alarm_devices enable row level security;   -- server functions only

create or replace function public.register_alarm_device(p_label text default null)
returns text language plpgsql security definer set search_path = public as $$
declare v_uid uuid := public._require_user(); v_key text;
begin
  v_key := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
  -- at most 5 phones per user: drop the oldest
  delete from public.alarm_devices where id in (
    select id from public.alarm_devices where user_id = v_uid order by coalesce(last_poll_at, created_at) desc offset 4);
  insert into public.alarm_devices(user_id, key_hash, label)
  values (v_uid, encode(sha256(convert_to(v_key, 'UTF8')), 'hex'), left(p_label, 100));
  return v_key;
end $$;
grant execute on function public.register_alarm_device(text) to authenticated;

create or replace function public.unregister_alarm_device(p_key text)
returns void language sql security definer set search_path = public as $$
  delete from public.alarm_devices where key_hash = encode(sha256(convert_to(coalesce(p_key, ''), 'UTF8')), 'hex')
$$;
grant execute on function public.unregister_alarm_device(text) to anon, authenticated;

-- {ok, last_id, items:[{id,type,title,body,order_id,urgent,url}]}; first call (after = null) returns no items
create or replace function public.alarm_poll(p_key text, p_after bigint default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare d public.alarm_devices; v_last bigint; v_items jsonb;
begin
  select * into d from public.alarm_devices where key_hash = encode(sha256(convert_to(coalesce(p_key, ''), 'UTF8')), 'hex');
  if not found then return jsonb_build_object('ok', false); end if;
  update public.alarm_devices set last_poll_at = now() where id = d.id;
  select coalesce(max(id), 0) into v_last from public.notifications where user_id = d.user_id;
  if p_after is null then return jsonb_build_object('ok', true, 'last_id', v_last, 'items', '[]'::jsonb); end if;
  select coalesce(jsonb_agg(x order by (x ->> 'id')::bigint), '[]'::jsonb) into v_items from (
    select jsonb_build_object('id', n.id, 'type', n.type, 'title', n.title, 'body', n.body, 'order_id', n.order_id,
             'url', public.push_url(n),
             'urgent', n.priority = 'critical' or n.type in ('new_order', 'order_reminder', 'confirm_in_app',
                       'order_escalated_merchant', 'courier_assigned', 'receipt_disputed', 'push_test')) as x
      from public.notifications n
     where n.user_id = d.user_id and n.id > p_after and n.created_at > now() - interval '15 minutes'
     order by n.id limit 10) t;
  return jsonb_build_object('ok', true, 'last_id', v_last, 'items', v_items);
end $$;
grant execute on function public.alarm_poll(text, bigint) to anon, authenticated;

-- deleting the account (profile renamed to "حساب محذوف") removes its phones too
create or replace function public.tg_alarm_devices_cleanup()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.full_name = 'حساب محذوف' and new.phone is null and old.full_name is distinct from new.full_name then
    delete from public.alarm_devices where user_id = new.id;
  end if;
  return null;
end $$;
drop trigger if exists profiles_alarm_devices_cleanup on public.profiles;
create trigger profiles_alarm_devices_cleanup after update of full_name on public.profiles
  for each row execute function public.tg_alarm_devices_cleanup();
