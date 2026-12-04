\set ON_ERROR_STOP 1
\set ADMIN  '''aaaaaaaa-0000-0000-0000-000000000001'''
\set MERCH  '''aaaaaaaa-0000-0000-0000-000000000002'''
\set MERCH2 '''aaaaaaaa-0000-0000-0000-000000000007'''
create or replace function pg_temp.login(p uuid) returns void language plpgsql as $$
begin perform set_config('request.jwt.claims', json_build_object('sub', p, 'role', 'authenticated')::text, false); perform set_config('role', 'authenticated', false); end $$;
create or replace function pg_temp.logout() returns void language plpgsql as $$
begin perform set_config('role', 'postgres', false); perform set_config('request.jwt.claims', '', false); end $$;
create or replace function pg_temp.expect_error(p_sql text, p_like text) returns void language plpgsql as $$
begin begin execute p_sql; exception when others then
  if sqlerrm not like p_like then raise exception 'expected "%" got "%"', p_like, sqlerrm; end if; return; end;
  raise exception 'expected error like "%" but succeeded: %', p_like, p_sql; end $$;
create or replace function pg_temp.check(p_ok boolean, p_msg text) returns void language plpgsql as $$
begin if not coalesce(p_ok, false) then raise exception 'ASSERTION FAILED: %', p_msg; end if; raise notice 'ok - %', p_msg; end $$;

select id as shop_with_orders from shops where name = 'سوبر ماركت الخير' \gset
\set CUST '''aaaaaaaa-0000-0000-0000-000000000003'''

-- every policy evaluates auth.uid()/is_admin()/is_support() once per query, never per row
select pg_temp.check((select count(*) from pg_policies where schemaname = 'public'
  and (coalesce(qual, '') || coalesce(with_check, '')) ~ '(?<!SELECT )(auth\.uid|is_admin|is_support|owns_shop)\(') = 0, 'no per-row auth/role function calls left in RLS');

-- merchant sees own shop orders only, via my_shop_ids()
select pg_temp.login(:MERCH);
select pg_temp.check((select count(*) from public.my_shop_ids()) >= 1, 'merchant has shops');
select pg_temp.check((select count(*) from orders o where o.shop_id not in (select public.my_shop_ids())) = 0, 'merchant sees no other shop orders');
select pg_temp.logout();

-- retention: old notifications deleted, recent kept
insert into notifications(user_id, type, title, created_at) values (:CUST, 'test_old', 'x', now() - interval '91 days'), (:CUST, 'test_new', 'x', now() - interval '10 days');
select public.process_retention();
select pg_temp.check((select count(*) from notifications where type = 'test_old') = 0 and (select count(*) from notifications where type = 'test_new') = 1, 'retention keeps 90 days of notifications');

-- dashboard still returns the same keys
select pg_temp.login(:ADMIN);
select pg_temp.check((select public.admin_dashboard() ?& array['orders_total','orders_completed','total_sales','daily','by_status']), 'admin dashboard keys');
select pg_temp.check((select jsonb_array_length(public.admin_dashboard() -> 'daily')) = 14, 'dashboard has 14 days');
select pg_temp.logout();
