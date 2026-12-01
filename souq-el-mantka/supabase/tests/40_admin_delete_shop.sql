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
-- merchant 2 registers a test shop with a product and a post, no orders
select pg_temp.login(:MERCH2);
select (public.register_merchant('تاجر تاني', '01000000007', null, null, jsonb_build_object('name', 'محل تجربة', 'category_id', 1,
  'city_id', (select id from cities limit 1), 'address', 'x', 'phone', '01000000007')) ->> 'shop_id') as test_shop \gset
select pg_temp.logout();
select pg_temp.login(:ADMIN);
select public.admin_set_shop_status(:'test_shop', 'approved');
select pg_temp.logout();
select pg_temp.login(:MERCH2);
insert into products(shop_id, name, price) values (:'test_shop', 'منتج', 10);
insert into posts(shop_id, body) values (:'test_shop', 'منشور');
select pg_temp.expect_error(format($$select public.admin_delete_shop(%L, 'محل تجربة')$$, :'test_shop'), '%FORBIDDEN_ADMIN_ONLY%');
select pg_temp.logout();

select pg_temp.login(:ADMIN);
select pg_temp.expect_error(format($$select public.admin_delete_shop(%L, 'اسم غلط')$$, :'test_shop'), '%CONFIRM_NAME_MISMATCH%');
select pg_temp.expect_error(format($$select public.admin_delete_shop(%L, 'سوبر ماركت الخير')$$, :'shop_with_orders'), '%SHOP_HAS_ORDERS%');
select pg_temp.check((public.admin_delete_shop(:'test_shop', 'محل تجربة') ->> 'merchant_removed')::boolean, 'shop without orders deleted, merchant reverted to customer');
select pg_temp.logout();
select pg_temp.check((select count(*) from shops where id = :'test_shop') = 0, 'shop row gone');
select pg_temp.check((select count(*) from products where shop_id = :'test_shop') = 0 and (select count(*) from posts where shop_id = :'test_shop') = 0, 'products and posts removed');
select pg_temp.check(not public.has_role('merchant', :MERCH2), 'merchant role removed');
select pg_temp.check((select count(*) from audit_logs where action = 'delete_shop') = 1, 'deletion audited');
select pg_temp.check((select count(*) from notifications where type = 'shop_deleted' and user_id = :MERCH2) = 1, 'owner notified');
select pg_temp.check((select count(*) from shops where id = :'shop_with_orders') = 1, 'shop with orders kept');
