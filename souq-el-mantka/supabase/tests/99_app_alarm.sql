-- Android app alarm: per-phone key, polling own notifications only.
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

select pg_temp.login(:MERCH);
select register_alarm_device('Redmi') as k1 \gset
select pg_temp.check(length(:'k1') = 64, 'key handed to the phone');
select pg_temp.check((select count(*) from alarm_devices) = 0, 'table not readable by the app (RLS)');
select pg_temp.logout();
set role anon;
select pg_temp.check(not (alarm_poll('wrong', null) ->> 'ok')::boolean, 'wrong key reads nothing');
select (alarm_poll(:'k1', null) ->> 'last_id')::bigint as last0 \gset
select pg_temp.check(jsonb_array_length(alarm_poll(:'k1', null) -> 'items') = 0, 'first poll: no old items');
reset role;
select _notify(:MERCH, 'new_order', 'طلب جديد #900', '2 × شاورما', null, 'critical');
select _notify(:CUST, 'order_status', 'not mine', '', null, 'normal');
set role anon;
select pg_temp.check(jsonb_array_length(alarm_poll(:'k1', :last0) -> 'items') = 1, 'only my new notification');
select pg_temp.check((alarm_poll(:'k1', :last0) -> 'items' -> 0 ->> 'urgent')::boolean
  and alarm_poll(:'k1', :last0) -> 'items' -> 0 ->> 'url' = '#/merchant/orders', 'new order is urgent and opens orders');
select pg_temp.check(jsonb_array_length(alarm_poll(:'k1', (alarm_poll(:'k1', null) ->> 'last_id')::bigint) -> 'items') = 0, 'nothing after the newest id');
select unregister_alarm_device(:'k1');
select pg_temp.check(not (alarm_poll(:'k1', null) ->> 'ok')::boolean, 'unregistered key stops working');
reset role;
