\set QUIET on
\pset pager off
select (select id from profiles where full_name = 'عميل رقم 100') cust, (select uid from (select m.user_id uid from merchants m join shops s on s.merchant_id = m.id where s.name = 'محل رقم 31') x) merch,
       (select id from shops where name = 'محل رقم 31') shop, (select user_id from couriers limit 1) cour,
       (select user_id from user_roles where role = 'super_admin' limit 1) adm \gset
create or replace function pg_temp.login(p uuid) returns void language plpgsql as $$
begin perform set_config('request.jwt.claims', json_build_object('sub', p, 'role', 'authenticated')::text, false); perform set_config('role', 'authenticated', false); end $$;
create or replace function pg_temp.bench(label text, q text, n int default 5) returns void language plpgsql as $$
declare t0 timestamptz; best numeric := 1e9; i int; ms numeric;
begin for i in 1..n loop t0 := clock_timestamp(); execute q; ms := extract(epoch from clock_timestamp() - t0) * 1000; best := least(best, ms); end loop;
  raise notice '% ms  %', lpad(round(best, 1)::text, 8), label; end $$;
\set QUIET off
select pg_temp.bench('process_order_timers (cron every 5 s)', 'select public.process_order_timers()');
select pg_temp.login(:'adm');
select pg_temp.bench('admin_dashboard', 'select public.admin_dashboard()', 3);
select pg_temp.bench('dispatch_board', 'select * from public.dispatch_board()');
select pg_temp.bench('admin_couriers_overview (30 couriers ledgers)', 'select * from public.admin_couriers_overview()', 3);
select pg_temp.bench('control center: escalated/open orders', $q$select * from orders where status in ('PENDING','ESCALATED') order by created_at limit 50$q$);
select pg_temp.bench('admin orders page (latest 50)', 'select * from orders order by created_at desc limit 50');
select pg_temp.login(:'merch');
select pg_temp.bench('merchant: active orders', format($q$select o.*, (select json_agg(i) from order_items i where i.order_id = o.id) from orders o where shop_id = %L and status in ('PENDING','ESCALATED','ACCEPTED','PREPARING','READY','OUT_FOR_DELIVERY') order by created_at desc$q$, :'shop'));
select pg_temp.bench('merchant: history page (50)', format($q$select * from orders where shop_id = %L order by created_at desc limit 50$q$, :'shop'));
select pg_temp.bench('merchant_dashboard', format('select public.merchant_dashboard(%L)', :'shop'), 3);
select pg_temp.login(:'cust');
select pg_temp.bench('customer: my orders', $q$select * from orders where customer_id = auth.uid() order by created_at desc limit 30$q$);
select pg_temp.bench('customer: notifications', $q$select * from notifications where user_id = auth.uid() order by created_at desc limit 50$q$);
select pg_temp.bench('customer: unread count', $q$select count(*) from notifications where user_id = auth.uid() and not is_read$q$);
select pg_temp.bench('home: approved shops', $q$select *, is_open_now(shops) from shops where status = 'approved' order by is_featured desc, rating_avg desc limit 40$q$);
select pg_temp.bench('feed (latest 20 posts)', $q$select * from posts where not is_hidden order by created_at desc limit 20$q$);
select pg_temp.login(:'cour');
select pg_temp.bench('courier: ledger', 'select public.courier_ledger()');
select pg_temp.bench('courier: active deliveries', $q$select * from orders where courier_id = auth.uid() and status in ('ACCEPTED','PREPARING','READY','OUT_FOR_DELIVERY')$q$);
