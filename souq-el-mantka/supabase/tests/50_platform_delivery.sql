\set ON_ERROR_STOP 1
\set ADMIN  '''aaaaaaaa-0000-0000-0000-000000000001'''
\set MERCH  '''aaaaaaaa-0000-0000-0000-000000000002'''
\set CUST   '''aaaaaaaa-0000-0000-0000-000000000003'''
\set SUP1   '''aaaaaaaa-0000-0000-0000-000000000005'''
\set COUR   '''aaaaaaaa-0000-0000-0000-000000000008'''
\set COUR2  '''aaaaaaaa-0000-0000-0000-000000000009'''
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
create or replace function pg_temp.new_order(p_shop uuid, p_prod uuid) returns uuid language sql as $$
  select (public.place_order(p_shop, jsonb_build_array(jsonb_build_object('product_id', p_prod, 'quantity', 1)), 'delivery', gen_random_uuid(), 'شارع النيل') ->> 'id')::uuid $$;

insert into auth.users(id, email, raw_user_meta_data) values
  (:COUR,  '201000000008@phone.test', '{"full_name":"طيار أول","phone":"201000000008"}'),
  (:COUR2, '201000000009@phone.test', '{"full_name":"طيار تاني","phone":"201000000009"}');
select id as shop_id from shops where name = 'سوبر ماركت الخير' \gset
select id as oil from products where name like 'زيت%' limit 1 \gset
-- clean slate for the customer's open-order limit
update orders set status = 'COMPLETED' where customer_id = :CUST and status in ('PENDING','ESCALATED');

-- admin: platform delivery for the shop + two couriers
select pg_temp.login(:MERCH);
select pg_temp.expect_error(format($$update shops set delivery_mode = 'platform' where id = %L$$, :'shop_id'), '%FORBIDDEN_FIELD%');
select pg_temp.logout();
select pg_temp.login(:ADMIN);
select public.admin_set_delivery_mode(:'shop_id', 'platform');
select public.admin_upsert_courier(:COUR, '01000000008', 'motorcycle', true, 1000);
select public.admin_upsert_courier(:COUR2, '01000000009', 'motorcycle', true, 1000);
select public.admin_update_setting('delivery', '{"platform_fee":15,"courier_pay":10,"refusal_limit":2,"prepay_instapay":"souq@instapay","prepay_wallet":"01000000000"}');
select pg_temp.logout();
select pg_temp.check(public.is_courier(:COUR), 'courier registered');

-- order with platform delivery: fee comes from the platform setting
select pg_temp.login(:CUST);
select pg_temp.new_order(:'shop_id', :'oil') as o1 \gset
select pg_temp.logout();
select pg_temp.check((select delivery_mode = 'platform' and delivery_fee = 15 from orders where id = :'o1'), 'platform delivery fee applied');

select pg_temp.login(:MERCH);
select public.merchant_respond_order(:'o1', true);
select public.merchant_update_order_status(:'o1', 'PREPARING');
select pg_temp.expect_error(format($$select public.merchant_update_order_status(%L, 'OUT_FOR_DELIVERY')$$, :'o1'), '%PLATFORM_COURIER_HANDLES_DELIVERY%');
select pg_temp.logout();

-- couriers can't see unassigned orders
select pg_temp.login(:COUR);
select pg_temp.check((select count(*) from orders where id = :'o1') = 0, 'courier cannot see unassigned order');
select public.courier_set_available(true);
select pg_temp.logout();

-- dispatch: support assigns courier 1
select pg_temp.login(:CUST);
select pg_temp.expect_error(format($$select public.assign_courier(%L, %L)$$, :'o1', :COUR), '%FORBIDDEN_SUPPORT_ONLY%');
select pg_temp.logout();
select pg_temp.login(:SUP1);
select pg_temp.check((select count(*) from public.dispatch_board() where order_id = :'o1' and courier_id is null) = 1, 'order waits on the dispatch board');
select public.assign_courier(:'o1', :COUR);
select pg_temp.logout();
select pg_temp.check((select count(*) from notifications where type = 'courier_assigned' and user_id = :COUR) = 1, 'courier notified');
select pg_temp.check((select count(*) from notifications where type = 'courier_on_way' and user_id = :MERCH) = 1, 'shop told the courier is coming');

select pg_temp.login(:COUR2);
select pg_temp.check((select count(*) from orders where id = :'o1') = 0, 'other courier cannot see it');
select pg_temp.expect_error(format($$select public.courier_pickup(%L, 75.5)$$, :'o1'), '%ORDER_NOT_FOUND%');
select pg_temp.logout();

select pg_temp.login(:COUR);
select pg_temp.check((select count(*) from orders where id = :'o1') = 1 and (select count(*) from order_items where order_id = :'o1') = 1, 'assigned courier sees order + items');
select public.courier_pickup(:'o1', 75.5);
select pg_temp.check((select status from orders where id = :'o1') = 'OUT_FOR_DELIVERY', 'picked up → out for delivery');
select public.courier_deliver(:'o1', 90.5);
select pg_temp.check((select status = 'OUT_FOR_DELIVERY' and handed_over_by = 'courier' from orders where id = :'o1'), 'delivered → waiting for the customer to confirm');
select pg_temp.check((public.courier_ledger() ->> 'today_earnings')::numeric = 0, 'courier fee counts after the customer confirms');
select pg_temp.logout();
select pg_temp.login(:CUST); select public.customer_confirm_receipt(:'o1', true); select pg_temp.logout();
select pg_temp.check((select status from orders where id = :'o1') = 'COMPLETED', 'customer confirmed → completed');
select pg_temp.login(:COUR);
select pg_temp.check((public.courier_ledger() ->> 'owed_to_platform')::numeric = 5, 'courier owes 90.5 − 75.5 − 10 = 5');
select pg_temp.check((public.courier_ledger() ->> 'today_earnings')::numeric = 10, 'courier earned 10');
select pg_temp.logout();
select pg_temp.check((select count(*) from commissions where order_id = :'o1') = 1, 'commission recorded on completion');

-- refusals → prepayment
select pg_temp.login(:CUST);
select pg_temp.new_order(:'shop_id', :'oil') as o2 \gset
select pg_temp.new_order(:'shop_id', :'oil') as o3 \gset
select pg_temp.logout();
select pg_temp.login(:MERCH); select public.merchant_respond_order(:'o2', true); select public.merchant_respond_order(:'o3', true); select pg_temp.logout();
select pg_temp.login(:SUP1); select public.assign_courier(:'o2', :COUR); select public.assign_courier(:'o3', :COUR); select pg_temp.logout();
select pg_temp.login(:COUR);
select public.courier_pickup(:'o2', 75.5);
select pg_temp.expect_error(format($$select public.courier_report_refused(%L, '')$$, :'o2'), '%REASON_REQUIRED%');
select public.courier_report_refused(:'o2', 'مش عايز الطلب');
select pg_temp.logout();
select pg_temp.check((select refusal_count = 1 and not requires_prepayment from profiles where id = :CUST), 'one refusal counted');
select pg_temp.login(:COUR); select public.courier_pickup(:'o3', 75.5); select public.courier_report_refused(:'o3', 'مردش على التليفون'); select pg_temp.logout();
select pg_temp.check((select requires_prepayment from profiles where id = :CUST), 'two refusals → prepayment required');
select pg_temp.check((select count(*) from notifications where type = 'prepay_required' and user_id = :CUST) = 1, 'customer informed');

select count(*) as before_new from notifications where type = 'new_order' \gset
select pg_temp.login(:CUST);
select pg_temp.expect_error($$update profiles set requires_prepayment = false where id = auth.uid()$$, '%FORBIDDEN_FIELD%');
select pg_temp.new_order(:'shop_id', :'oil') as o4 \gset
select pg_temp.check((select status from orders where id = :'o4') = 'AWAITING_PAYMENT', 'next order waits for prepayment');
select pg_temp.logout();
select pg_temp.check((select count(*) from notifications where type = 'new_order') = :before_new, 'shop not notified before payment');
update orders set created_at = now() - interval '5 minutes' where id = :'o4';
select pg_temp.check((public.process_order_timers() ->> 'escalated')::int = 0, 'unpaid orders never escalate');

select pg_temp.login(:CUST); select public.customer_prepay_reference(:'o4', 'IP-778899'); select pg_temp.logout();
select pg_temp.login(:MERCH);
select pg_temp.expect_error(format($$select public.confirm_prepayment(%L)$$, :'o4'), '%FORBIDDEN_SUPPORT_ONLY%');
select pg_temp.logout();
select pg_temp.login(:SUP1); select public.confirm_prepayment(:'o4'); select pg_temp.logout();
select pg_temp.check((select status = 'PENDING' and payment_status = 'prepaid' and prepay_reference = 'IP-778899' and created_at > now() - interval '5 seconds' from orders where id = :'o4'), 'prepayment confirmed → order goes to the shop, timer restarts');
select pg_temp.check((select count(*) from notifications where type = 'new_order') = :before_new + 1, 'shop notified after payment');

-- courier does not collect cash for prepaid orders
select pg_temp.login(:MERCH); select public.merchant_respond_order(:'o4', true); select pg_temp.logout();
select pg_temp.login(:SUP1); select public.assign_courier(:'o4', :COUR2); select pg_temp.logout();
select pg_temp.login(:COUR2); select public.courier_pickup(:'o4', 75.5); select public.courier_deliver(:'o4', 90.5); select pg_temp.logout();
select pg_temp.check((select courier_collected from orders where id = :'o4') = 0, 'no cash collected for a prepaid order');

-- settlement
select pg_temp.login(:ADMIN);
select pg_temp.check((select (ledger ->> 'balance')::numeric from public.admin_couriers_overview() where user_id = :COUR) = 5 - 151, 'courier 1 balance: 5 owed − 151 paid to shops for refused orders');
select public.admin_record_courier_settlement(:COUR, -146, 'تعويض الطلبات المرفوضة');
select pg_temp.check((select (ledger ->> 'balance')::numeric from public.admin_couriers_overview() where user_id = :COUR) = 0, 'settlement clears the balance');
select public.admin_reset_prepayment(:CUST);
select pg_temp.logout();
select pg_temp.check((select not requires_prepayment and refusal_count = 0 from profiles where id = :CUST), 'admin can reset prepayment');
