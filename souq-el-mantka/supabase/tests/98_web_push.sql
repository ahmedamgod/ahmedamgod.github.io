-- Web Push: device registration, test push, tap URLs, relay through pg_net (when the extension exists).
\set ON_ERROR_STOP 1
\set ADMIN    '''aaaaaaaa-0000-0000-0000-000000000001'''
\set MERCH    '''aaaaaaaa-0000-0000-0000-000000000002'''
\set CUST     '''aaaaaaaa-0000-0000-0000-000000000003'''
\set CUST2    '''aaaaaaaa-0000-0000-0000-000000000004'''
\set SUP1     '''aaaaaaaa-0000-0000-0000-000000000005'''
\set SUP2     '''aaaaaaaa-0000-0000-0000-000000000006'''
\set MERCH2   '''aaaaaaaa-0000-0000-0000-000000000007'''
create or replace function pg_temp.login(p uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', p, 'role', 'authenticated')::text, false);
  perform set_config('role', 'authenticated', false);
end $$;
create or replace function pg_temp.logout() returns void language plpgsql as $$
begin
  perform set_config('role', 'postgres', false);
  perform set_config('request.jwt.claims', '', false);
end $$;
create or replace function pg_temp.expect_error(p_sql text, p_like text) returns void language plpgsql as $$
begin
  begin
    execute p_sql;
  exception when others then
    if sqlerrm not like p_like then
      raise exception 'expected error like "%" but got "%" for: %', p_like, sqlerrm, p_sql;
    end if;
    return;
  end;
  raise exception 'expected error like "%" but statement succeeded: %', p_like, p_sql;
end $$;
create or replace function pg_temp.check(p_ok boolean, p_msg text) returns void language plpgsql as $$
begin
  if not coalesce(p_ok, false) then raise exception 'ASSERTION FAILED: %', p_msg; end if;
  raise notice 'ok - %', p_msg;
end $$;

-- registration
select pg_temp.login(:MERCH);
select pg_temp.expect_error($$select register_push('http://x', 'k', 'a')$$, '%INVALID_SUBSCRIPTION%');
select pg_temp.expect_error($$select register_push('https://fcm.googleapis.com/fcm/send/abc', '', 'a')$$, '%INVALID_SUBSCRIPTION%');
select register_push('https://fcm.googleapis.com/fcm/send/abc', 'BKEY', 'AUTH', 'test-agent');
select register_push('https://fcm.googleapis.com/fcm/send/abc', 'BKEY2', 'AUTH2', 'test-agent');
select pg_temp.check((select count(*) from push_tokens where token = 'https://fcm.googleapis.com/fcm/send/abc') = 1, 'one row per device, refreshed');
select pg_temp.check((select p256dh from push_tokens where token = 'https://fcm.googleapis.com/fcm/send/abc') = 'BKEY2', 'keys refreshed');
select pg_temp.check((push_status() ->> 'my_devices')::int = 1, 'push_status counts my devices');
select pg_temp.check(push_status() ->> 'vapid_public' is null, 'no public key until the workflow sets it');
select pg_temp.check(not (push_status() ->> 'configured')::boolean, 'not configured locally');
-- a shared phone: another account signs in on the same device
select pg_temp.login(:CUST);
select register_push('https://fcm.googleapis.com/fcm/send/abc', 'BKEY3', 'AUTH3');
select pg_temp.check((select count(*) from push_tokens) = 1, 'customer cannot see others devices (RLS) and owns this one now');
select pg_temp.login(:MERCH);
select pg_temp.check((push_status() ->> 'my_devices')::int = 0, 'moved away from the merchant');
select register_push('https://fcm.googleapis.com/fcm/send/abc', 'BKEY', 'AUTH');
-- nobody can read the private config
select pg_temp.expect_error($$select * from souq_meta.push_config$$, '%permission denied%');
select pg_temp.expect_error($$select tg_notification_push()$$, '%');
-- test push writes a notification (and the trigger stays quiet without pg_net)
select pg_temp.check(send_test_push() = 1, 'send_test_push returns my device count');
select pg_temp.check(exists (select 1 from notifications where user_id = :MERCH and type = 'push_test' and priority = 'critical'), 'test notification created');
select pg_temp.logout();
-- unregister only my own
select pg_temp.login(:CUST);
select unregister_push('https://fcm.googleapis.com/fcm/send/abc');
select pg_temp.logout();
select pg_temp.check((select count(*) from push_tokens where token = 'https://fcm.googleapis.com/fcm/send/abc') = 1, 'cannot unregister another users device');

-- tap URLs
select pg_temp.check(push_url(row(1, :MERCH, 'new_order', 't', 'b', null, '{}', 'critical', false, now())::notifications) = '#/merchant/orders', 'new order opens shop orders');
select pg_temp.check(push_url(row(1, :CUST, 'order_status', 't', 'b', 'bbbbbbbb-0000-0000-0000-000000000001', '{}', 'normal', false, now())::notifications)
  = '#/orders/bbbbbbbb-0000-0000-0000-000000000001', 'status update opens the order');
select pg_temp.check(push_url(row(1, :CUST, 'new_review', 't', 'b', null, '{}', 'normal', false, now())::notifications) = '#/notifications', 'others open notifications');

-- relay (only when pg_net is installed: real Supabase or the local stub)
do $$
declare n0 bigint; n1 bigint; b jsonb;
begin
  if not exists (select 1 from pg_extension where extname = 'pg_net') then raise notice 'skip relay (no pg_net)'; return; end if;
  update souq_meta.push_config set hook_secret = 'testsecret';
  execute 'select count(*) from net.http_request_queue' into n0;
  perform _notify('aaaaaaaa-0000-0000-0000-000000000002', 'new_order', 'طلب جديد #1', 'body', null, 'critical');
  perform _notify('aaaaaaaa-0000-0000-0000-000000000001', 'new_order', 'no device', 'body', null, 'critical');
  execute 'select count(*) from net.http_request_queue' into n1;
  perform pg_temp.check(n1 = n0 + 1, 'one relay call, only for users with a device');
  execute 'select body from net.http_request_queue order by id desc limit 1' into b;
  perform pg_temp.check(b -> 'msg' ->> 'url' = '#/merchant/orders' and (b -> 'msg' ->> 'urgent')::boolean and jsonb_array_length(b -> 'subs') = 1
    and b -> 'subs' -> 0 ->> 'p256dh' = 'BKEY', 'payload has message, urgency and the device keys');
  execute 'select to_jsonb(headers ->> ''x-souq-secret'') from net.http_request_queue order by id desc limit 1' into b;
  perform pg_temp.check(b #>> '{}' = 'testsecret', 'shared secret sent in the header');
  -- the function answered "gone" for this phone -> subscription removed
  execute format('insert into net._http_response(id, status_code, content) values (1, 200, %L)',
    '{"souq_push":1,"sent":0,"gone":[' || (select id from push_tokens where token = 'https://fcm.googleapis.com/fcm/send/abc') || ']}');
  perform pg_temp.check(process_push_cleanup() = 1, 'cleanup found the expired phone');
  perform pg_temp.check(not exists (select 1 from push_tokens where token = 'https://fcm.googleapis.com/fcm/send/abc'), 'expired phone removed');
  update souq_meta.push_config set hook_secret = null;
end $$;
