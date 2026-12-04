-- Admin "act as the shop": the super admin can run merchant actions on any shop;
-- other merchants still cannot. Uses the users and shop from 10_order_lifecycle.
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

select s.id as shop_id from shops s join merchants m on m.id = s.merchant_id where m.user_id = :MERCH limit 1 \gset
select p.id as prod from products p left join inventory i on i.product_id = p.id
 where p.shop_id = :'shop_id' and p.is_available and not p.is_deleted and coalesce(i.quantity, 99) > 0 limit 1 \gset
update shops set is_open = true, working_hours = '{}'::jsonb where id = :'shop_id';

select pg_temp.login(:CUST);
select (public.place_order(:'shop_id', jsonb_build_array(jsonb_build_object('product_id', :'prod', 'quantity', 1)), 'pickup', gen_random_uuid()) ->> 'id') as ord \gset
select pg_temp.logout();

-- another merchant is refused
select pg_temp.login(:MERCH2);
select pg_temp.expect_error(format($$select public.merchant_respond_order(%L, true)$$, :'ord'), '%ORDER_NOT_FOUND%');
select pg_temp.logout();

-- the admin acts as the shop: accept, then move the order on
select pg_temp.login(:ADMIN);
select public.merchant_respond_order(:'ord', true, null, 15);
select pg_temp.logout();
select pg_temp.check((select status from orders where id = :'ord') = 'ACCEPTED', 'admin accepted the order for the shop');
select pg_temp.login(:ADMIN);
select public.merchant_update_order_status(:'ord', 'PREPARING', null);
select pg_temp.check((select count(*) from public.merchant_dashboard(:'shop_id')) >= 0, 'admin opens the shop dashboard');
select pg_temp.logout();
select pg_temp.check((select status from orders where id = :'ord') = 'PREPARING', 'admin moved the order to preparing');

-- the migration is safe to run again
select pg_temp.check((select count(*) from pg_proc where proname in ('merchant_respond_order', 'merchant_update_order_status', 'merchant_reply_review', 'merchant_request_subscription')
  and position('public.is_admin(v_uid)' in pg_get_functiondef(oid)) > 0) = 4, 'all merchant RPCs accept the admin');
