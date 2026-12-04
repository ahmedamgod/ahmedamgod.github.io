-- Customer confirms receipt: shop/courier hand over, customer says yes / no, auto-confirm, admin settles.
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
update shops set is_open = true, working_hours = '{}'::jsonb, delivery_mode = 'self', offers_delivery = true, offers_pickup = true,
  min_order = 0, delivery_per_km = 0 where id = :'shop_id';
update inventory set quantity = null where product_id = :'prod';

create or replace function pg_temp.order_for(p_shop uuid, p_prod uuid, p_kind fulfillment_type) returns uuid language plpgsql as $$
declare v uuid;
begin
  v := (public.place_order(p_shop, jsonb_build_array(jsonb_build_object('product_id', p_prod, 'quantity', 1)), p_kind, gen_random_uuid(),
        case when p_kind = 'delivery' then 'شارع النيل' end) ->> 'id')::uuid;
  return v;
end $$;

-- ---------------------------------------------------------------- delivery by the shop, customer says "not received"
select pg_temp.login(:CUST); select pg_temp.order_for(:'shop_id', :'prod', 'delivery') as d1 \gset
select pg_temp.expect_error(format($$select public.customer_confirm_receipt(%L, true)$$, :'d1'), '%RECEIPT_NOT_YET%');
select pg_temp.logout();
select pg_temp.login(:MERCH);
select public.merchant_respond_order(:'d1', true);
select public.merchant_update_order_status(:'d1', 'PREPARING');
select public.merchant_update_order_status(:'d1', 'READY');
select pg_temp.expect_error(format($$select public.merchant_update_order_status(%L, 'COMPLETED')$$, :'d1'), '%INVALID_TRANSITION%');
select public.merchant_update_order_status(:'d1', 'OUT_FOR_DELIVERY');
select public.merchant_update_order_status(:'d1', 'COMPLETED');
select pg_temp.logout();
select pg_temp.check((select status = 'OUT_FOR_DELIVERY' and handed_over_at is not null from orders where id = :'d1'), 'shop cannot complete: order waits for the customer');
select pg_temp.check((select count(*) from notifications where order_id = :'d1' and type = 'confirm_receipt' and user_id = :CUST) = 1, 'customer asked to confirm');

select pg_temp.login(:MERCH2);
select pg_temp.expect_error(format($$select public.customer_confirm_receipt(%L, true)$$, :'d1'), '%ORDER_NOT_FOUND%');
select pg_temp.logout();

select pg_temp.login(:CUST);
select public.customer_confirm_receipt(:'d1', false, 'محدش جالي');
select pg_temp.logout();
select pg_temp.check((select status = 'OUT_FOR_DELIVERY' and receipt_disputed_at is not null from orders where id = :'d1'), '"not received" flags the order');
select pg_temp.check((select count(*) from notifications where order_id = :'d1' and type = 'receipt_disputed' and user_id = :MERCH) = 1, 'shop told about the dispute');
select pg_temp.check((select count(*) from notifications where type = 'receipt_disputed' and user_id = :ADMIN) >= 1, 'admin told about the dispute');

-- disputed orders are never auto-confirmed; admin settles
update orders set handed_over_at = now() - interval '5 hours' where id = :'d1';
select public.process_receipt_autoconfirm();
select pg_temp.check((select status from orders where id = :'d1') = 'OUT_FOR_DELIVERY', 'disputed order not auto-completed');
select pg_temp.login(:MERCH);
select pg_temp.expect_error(format($$select public.admin_complete_order(%L)$$, :'d1'), '%FORBIDDEN%');
select pg_temp.logout();
select pg_temp.login(:ADMIN); select public.admin_complete_order(:'d1', 'اتأكدنا من الطيار'); select pg_temp.logout();
select pg_temp.check((select status = 'COMPLETED' and receipt_confirmed_by = 'admin' from orders where id = :'d1'), 'admin completed the disputed order');

-- ---------------------------------------------------------------- no answer -> auto-confirm after the set time
select pg_temp.login(:CUST); select pg_temp.order_for(:'shop_id', :'prod', 'delivery') as d2 \gset
select pg_temp.logout();
select pg_temp.login(:MERCH);
select public.merchant_respond_order(:'d2', true);
select public.merchant_update_order_status(:'d2', 'PREPARING');
select public.merchant_update_order_status(:'d2', 'READY');
select public.merchant_update_order_status(:'d2', 'OUT_FOR_DELIVERY');
select public.merchant_update_order_status(:'d2', 'COMPLETED');
select pg_temp.logout();
select pg_temp.check(public.process_receipt_autoconfirm() = 0, 'not before the time is up');
update orders set handed_over_at = now() - interval '121 minutes' where id = :'d2';
select pg_temp.check(public.process_receipt_autoconfirm() = 1, 'auto-confirmed after 120 minutes');
select pg_temp.check((select status = 'COMPLETED' and receipt_confirmed_by = 'auto' from orders where id = :'d2'), 'completed automatically');

-- ---------------------------------------------------------------- pickup: customer confirms at the shop
select pg_temp.login(:CUST); select pg_temp.order_for(:'shop_id', :'prod', 'pickup') as p1 \gset
select pg_temp.logout();
select pg_temp.login(:MERCH);
select public.merchant_respond_order(:'p1', true);
select public.merchant_update_order_status(:'p1', 'PREPARING');
select public.merchant_update_order_status(:'p1', 'READY');
select pg_temp.logout();
select pg_temp.login(:CUST); select public.customer_confirm_receipt(:'p1', true); select pg_temp.logout();
select pg_temp.check((select status = 'COMPLETED' and receipt_confirmed_by = 'customer' from orders where id = :'p1'), 'pickup: customer confirmed → completed');

-- nobody but the customer (or admin / timer) can complete
select pg_temp.check(not public.order_transition_allowed('OUT_FOR_DELIVERY', 'COMPLETED', 'merchant', 'delivery')
  and not public.order_transition_allowed('OUT_FOR_DELIVERY', 'COMPLETED', 'courier', 'delivery')
  and public.order_transition_allowed('OUT_FOR_DELIVERY', 'COMPLETED', 'customer', 'delivery'), 'only the customer completes');
