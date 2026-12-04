-- End-to-end test of the order lifecycle, escalation engine, follow-up
-- locking and security rules. Runs as the real API roles (anon /
-- authenticated) with RLS enforced. Any failed assertion aborts the run.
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

-- ------------------------------------------------------------ users (signup trigger creates profiles)
insert into auth.users(id, email, raw_user_meta_data) values
  (:ADMIN, '201000000001@phone.test', '{"full_name":"مدير النظام","phone":"201000000001"}'),
  (:MERCH, '201000000002@phone.test', '{"full_name":"عم حسن","phone":"201000000002"}'),
  (:CUST,  '201000000003@phone.test', '{"full_name":"سارة أحمد","phone":"201000000003"}'),
  (:CUST2, '201000000004@phone.test', '{"full_name":"محمد علي","phone":"201000000004"}'),
  (:SUP1,  '201000000005@phone.test', '{"full_name":"موظف متابعة ١","phone":"201000000005"}'),
  (:SUP2,  '201000000006@phone.test', '{"full_name":"موظف متابعة ٢","phone":"201000000006"}'),
  (:MERCH2,'201000000007@phone.test', '{"full_name":"تاجر تاني","phone":"201000000007"}');
select pg_temp.check((select count(*) from public.profiles) = 7, 'signup trigger created profiles');
select pg_temp.check((select count(*) from public.user_roles where role = 'customer') = 7, 'every user starts as customer');
select public.bootstrap_super_admin('201000000001');

-- ------------------------------------------------------------ admin sets up support staff
select pg_temp.login(:ADMIN);
select public.admin_update_employee(:SUP1, 'CS-01', false, true, true);
select public.admin_update_employee(:SUP2, 'CS-02', true, true, true);   -- supervisor
select pg_temp.check(public.is_support(:SUP1) and public.is_supervisor(:SUP2) and not public.is_supervisor(:SUP1), 'support roles');
select pg_temp.logout();

-- ------------------------------------------------------------ merchant registration
select pg_temp.login(:MERCH);
select public.register_merchant('حسن محمود', '01000000002', null, null, jsonb_build_object(
  'name', 'سوبر ماركت الخير', 'category_id', (select id from categories where slug = 'supermarkets'),
  'city_id', (select id from cities where name_en = 'Kom Ombo'), 'address', 'شارع المحطة', 'phone', '01000000002',
  'delivery_fee', 10, 'min_order', 20, 'lat', 24.477, 'lng', 32.946)) as reg \gset
\set SHOP '''' :reg '''::jsonb ->> ''shop_id'''
select (:'reg'::jsonb ->> 'shop_id') as shop_id \gset
select pg_temp.check((select status from shops where id = :'shop_id') = 'pending', 'new shop is pending approval');
select pg_temp.check(public.has_role('merchant'), 'merchant role granted');
-- merchant cannot approve itself
select pg_temp.expect_error(format($$update shops set status = 'approved' where id = %L$$, :'shop_id'), '%FORBIDDEN_FIELD%');
select pg_temp.expect_error($$select public.admin_set_shop_status((select id from shops limit 1), 'approved')$$, '%FORBIDDEN_ADMIN_ONLY%');
select pg_temp.logout();

-- customers cannot order from a pending shop and anon cannot see it
select pg_temp.login(:CUST);
select pg_temp.check((select count(*) from shops where id = :'shop_id') = 0, 'pending shop hidden from customers');
select pg_temp.logout();

select pg_temp.login(:ADMIN);
select public.admin_set_shop_status(:'shop_id', 'approved', null);
select pg_temp.logout();

-- ------------------------------------------------------------ catalog
select pg_temp.login(:MERCH);
insert into products(shop_id, name, price) values (:'shop_id', 'أرز ١ كيلو', 30) returning id as p_rice \gset
insert into products(shop_id, name, price) values (:'shop_id', 'زيت ١ لتر', 75.50) returning id as p_oil \gset
insert into products(shop_id, name, price, is_available) values (:'shop_id', 'سكر', 40, false) returning id as p_sugar \gset
update inventory set quantity = 5 where product_id = :'p_rice';
select pg_temp.check((select quantity from inventory where product_id = :'p_rice') = 5, 'merchant manages stock');
select pg_temp.expect_error(format($$update products set is_sponsored = true where id = %L$$, :'p_rice'), '%FORBIDDEN_FIELD%');
select pg_temp.logout();

-- merchant 2 cannot touch merchant 1 products (RLS: zero rows)
select pg_temp.login(:MERCH2);
update products set price = 1 where id = :'p_rice';
select pg_temp.logout();
select pg_temp.check((select price from products where id = :'p_rice') = 30, 'other merchant cannot edit product');

-- ------------------------------------------------------------ anonymous discovery
set role anon;
select pg_temp.check((select count(*) from public.nearby_shops(24.4766, 32.9465)) = 1, 'anon sees approved shop via nearby_shops');
select pg_temp.check((select distance_km from public.nearby_shops(24.4766, 32.9465)) < 1, 'distance computed');
select pg_temp.check((select count(*) from products) = 3, 'anon sees the products of an approved shop');
select pg_temp.check((select count(*) from orders) = 0, 'anon sees no orders');
reset role;

-- ------------------------------------------------------------ placing orders
select pg_temp.login(:CUST);
select pg_temp.expect_error(format($$select public.place_order(%L, '[{"product_id":"%s","quantity":1}]', 'delivery', gen_random_uuid(), 'x')$$,
  :'shop_id', :'p_sugar'), '%PRODUCT_UNAVAILABLE%');
select pg_temp.expect_error(format($$select public.place_order(%L, '[{"product_id":"%s","quantity":9}]', 'delivery', gen_random_uuid(), 'x')$$,
  :'shop_id', :'p_rice'), '%INSUFFICIENT_STOCK%');
select pg_temp.expect_error(format($$select public.place_order(%L, '[{"product_id":"%s","quantity":1}]', 'delivery', gen_random_uuid(), null)$$,
  :'shop_id', :'p_rice'), '%DELIVERY_ADDRESS_REQUIRED%');
select pg_temp.expect_error(format($$select public.place_order(%L, '[{"product_id":"%s","quantity":-3}]', 'pickup', gen_random_uuid())$$,
  :'shop_id', :'p_rice'), '%INVALID_QUANTITY%');
-- client tries to smuggle a price: it is ignored, the DB price is used
select gen_random_uuid() as req1 \gset
select public.place_order(:'shop_id',
  jsonb_build_array(jsonb_build_object('product_id', :'p_rice', 'quantity', 1, 'price', 0.01),
                    jsonb_build_object('product_id', :'p_rice', 'quantity', 1),
                    jsonb_build_object('product_id', :'p_oil', 'quantity', 1)),
  'delivery', :'req1', 'شارع النيل، كوم أمبو', 24.47, 32.94, null, 'بسرعة لو سمحت') as o1 \gset
select (:'o1'::jsonb ->> 'id') as order1 \gset
select pg_temp.check((select subtotal from orders where id = :'order1') = 135.50, 'subtotal computed server-side (2×30 + 75.50)');
select pg_temp.check((select total from orders where id = :'order1') = 145.50, 'total includes delivery fee');
-- double submit with the same idempotency key
select pg_temp.check((public.place_order(:'shop_id', '[{"product_id":"00000000-0000-0000-0000-000000000000","quantity":1}]',
  'pickup', :'req1') ->> 'duplicate')::boolean, 'duplicate submission returns the original order');
select pg_temp.check((select count(*) from orders) = 1, 'only one order created');
select pg_temp.check((select quantity from inventory where product_id = :'p_rice') = 3, 'stock reserved');
-- direct status update is impossible for clients
update orders set status = 'ACCEPTED' where id = :'order1';
select pg_temp.check((select status from orders where id = :'order1') = 'PENDING', 'customer cannot update order directly (RLS)');
select pg_temp.logout();
select pg_temp.expect_error(format($$update orders set status = 'ACCEPTED' where id = %L$$, :'order1'), '%ORDER_STATUS_DIRECT_UPDATE_FORBIDDEN%');

select pg_temp.check((select count(*) from notifications where type = 'new_order' and user_id = :MERCH and priority = 'critical') = 1,
  'merchant notified immediately');
select pg_temp.check((select merchant_notified_at from orders where id = :'order1') is not null, 'merchant_notified_at recorded');

select pg_temp.login(:CUST2);
select pg_temp.check((select count(*) from orders) = 0, 'other customer cannot see the order');
select pg_temp.check((select count(*) from order_items) = 0, 'other customer cannot see order items');
select pg_temp.expect_error(format($$select public.customer_cancel_order(%L)$$, :'order1'), '%ORDER_NOT_FOUND%');
select pg_temp.logout();

select pg_temp.login(:MERCH2);
select pg_temp.check((select count(*) from orders) = 0, 'other merchant cannot see the order');
select pg_temp.expect_error(format($$select public.merchant_respond_order(%L, true)$$, :'order1'), '%ORDER_NOT_FOUND%');
select pg_temp.logout();

-- ------------------------------------------------------------ escalation engine
select pg_temp.check((public.process_order_timers() ->> 'reminders')::int = 0, 'no reminder before 30s');
update orders set created_at = now() - interval '31 seconds' where id = :'order1';
select pg_temp.check((public.process_order_timers() ->> 'reminders')::int = 1, 'reminder at 30s');
select pg_temp.check((public.process_order_timers() ->> 'reminders')::int = 0, 'reminder sent only once');
select pg_temp.check((select status from orders where id = :'order1') = 'PENDING', 'still pending at 31s');
update orders set created_at = now() - interval '61 seconds' where id = :'order1';
select pg_temp.check((public.process_order_timers() ->> 'escalated')::int = 1, 'escalated at 60s');
select pg_temp.check((select status from orders where id = :'order1') = 'ESCALATED', 'status ESCALATED');
select pg_temp.check((select count(*) from order_escalations where order_id = :'order1' and status = 'open') = 1, 'escalation record opened');
select pg_temp.check((select count(*) from notifications where type = 'order_escalated' and order_id = :'order1') = 2, 'both support employees notified');
select pg_temp.check((select count(*) from notifications where type = 'order_delayed' and user_id = :CUST) = 1, 'customer informed of the delay');
select pg_temp.check((public.process_order_timers() ->> 'escalated')::int = 0, 'escalation happens once');

-- ------------------------------------------------------------ order control center
select pg_temp.login(:CUST);
select pg_temp.expect_error($$select * from public.control_center_queue('active')$$, '%FORBIDDEN_SUPPORT_ONLY%');
select pg_temp.check((select count(*) from order_escalations) = 0, 'customer cannot read escalations');
select pg_temp.logout();

select pg_temp.login(:SUP1);
select pg_temp.check((select count(*) from public.control_center_queue('active')) = 1, 'order visible in control center');
select pg_temp.check((select merchant_phone from public.control_center_queue('active')) = '01000000002', 'merchant phone shown');
select pg_temp.expect_error(format($$select public.support_log_call(%L, 'merchant', 'merchant_no_answer')$$, :'order1'), '%CLAIM_ORDER_FIRST%');
select public.support_claim_order(:'order1');
select public.support_log_call(:'order1', 'merchant', 'merchant_no_answer', 'رن ومحدش رد');
select public.support_log_call(:'order1', 'merchant', 'merchant_confirmed', 'قال هيقبل حالاً');
select pg_temp.expect_error(format($$select public.support_log_call(%L, 'customer', 'merchant_answered')$$, :'order1'), '%OUTCOME_TARGET_MISMATCH%');
select pg_temp.check((select status from orders where id = :'order1') = 'ESCALATED', 'verbal confirmation does NOT accept the order');
select pg_temp.check(not public.order_transition_allowed('ESCALATED', 'ACCEPTED', 'support', 'delivery'), 'support can never accept');
select pg_temp.expect_error(format($$select public.support_cancel_order(%L, 'x')$$, :'order1'), '%CUSTOMER_CANCEL_REQUEST_NOT_RECORDED%');
select public.support_add_note(:'order1', 'المحل كان زحمة');
select public.support_message_customer(:'order1', 'بنتابع مع المحل، دقايق ويأكد');
select pg_temp.check((select count(*) from call_attempts where order_id = :'order1') = 2, 'call attempts recorded with server time');
select pg_temp.logout();

select pg_temp.login(:SUP2);   -- second employee (supervisor) is blocked by the lock unless forcing
select pg_temp.expect_error(format($$select public.support_claim_order(%L)$$, :'order1'), '%ORDER_LOCKED_BY%');
select pg_temp.logout();

-- 3 minutes: supervisor alert
update orders set created_at = now() - interval '181 seconds' where id = :'order1';
select pg_temp.check((public.process_order_timers() ->> 'supervisor_alerts')::int = 1, 'supervisor alerted at 3 min');
select pg_temp.check((select count(*) from notifications where type = 'order_supervisor_alert' and user_id in (:SUP2, :ADMIN)) = 2,
  'supervisor + admin notified (not regular employee)');
-- lock expiry releases the order
update order_escalations set lock_expires_at = now() - interval '1 second' where order_id = :'order1';
select pg_temp.check((public.process_order_timers() ->> 'locks_released')::int = 1, 'expired lock released');
select pg_temp.login(:SUP2);
select public.support_claim_order(:'order1');
select pg_temp.check((select assigned_to from order_escalations where order_id = :'order1') = :SUP2, 'another employee can claim after expiry');
select pg_temp.logout();

-- ------------------------------------------------------------ merchant responds (only the merchant can)
select pg_temp.login(:MERCH);
select pg_temp.expect_error(format($$select public.merchant_update_order_status(%L, 'COMPLETED')$$, :'order1'), '%INVALID_TRANSITION%');
select public.merchant_respond_order(:'order1', true);
select pg_temp.check((select status from orders where id = :'order1') = 'ACCEPTED', 'merchant accepted');
select pg_temp.check((select responded_at from orders where id = :'order1') is not null, 'response time recorded');
select pg_temp.logout();
select pg_temp.check((select status from order_escalations where order_id = :'order1') = 'resolved', 'escalation auto-resolved');
select pg_temp.check((select resolution from order_escalations where order_id = :'order1') = 'merchant_accepted', 'resolution recorded');

select pg_temp.login(:CUST);
select pg_temp.expect_error(format($$select public.customer_cancel_order(%L)$$, :'order1'), '%ORDER_ALREADY_CONFIRMED_CANNOT_CANCEL%');
select pg_temp.expect_error(format($$select public.submit_review(%L, 5)$$, :'order1'), '%REVIEW_ONLY_COMPLETED_ORDERS%');
select pg_temp.logout();

select pg_temp.login(:MERCH);
select public.merchant_update_order_status(:'order1', 'PREPARING');
select public.merchant_update_order_status(:'order1', 'READY');
select public.merchant_update_order_status(:'order1', 'OUT_FOR_DELIVERY');
select public.merchant_update_order_status(:'order1', 'COMPLETED');
select pg_temp.logout();
select pg_temp.check((select status = 'OUT_FOR_DELIVERY' and handed_over_by = 'merchant' from orders where id = :'order1'), 'shop can only say it handed the order over');
select pg_temp.login(:CUST);
select public.customer_confirm_receipt(:'order1', true);
select pg_temp.logout();
select pg_temp.check((select status = 'COMPLETED' and receipt_confirmed_by = 'customer' from orders where id = :'order1'), 'customer confirmed receipt → completed');
select pg_temp.check((select count(*) from order_status_history where order_id = :'order1') = 7, 'full status history kept');
select pg_temp.check((select amount from commissions where order_id = :'order1') = 6.78, 'commission 5% of 135.50 recorded on completion');

select pg_temp.login(:CUST);
select public.submit_review(:'order1', 4, 'كويس بس اتأخر شوية');
select pg_temp.check((select count(*) from order_status_history) = 7, 'customer sees own order history');
select pg_temp.logout();
select pg_temp.check((select rating_avg from shops where id = :'shop_id') = 4, 'shop rating updated');

-- ------------------------------------------------------------ customer cancellation restores stock
select pg_temp.login(:CUST);
select (public.place_order(:'shop_id', jsonb_build_array(jsonb_build_object('product_id', :'p_rice', 'quantity', 3)),
  'pickup', gen_random_uuid()) ->> 'id') as order2 \gset
select pg_temp.check((select quantity from inventory where product_id = :'p_rice') = 0, 'stock now 0');
select public.customer_cancel_order(:'order2', 'غيرت رأيي');
select pg_temp.check((select quantity from inventory where product_id = :'p_rice') = 3, 'stock restored after cancel');
select pg_temp.logout();

-- ------------------------------------------------------------ support cancel only at customer's request
select pg_temp.login(:CUST2);
select (public.place_order(:'shop_id', jsonb_build_array(jsonb_build_object('product_id', :'p_oil', 'quantity', 1)),
  'pickup', gen_random_uuid()) ->> 'id') as order3 \gset
select pg_temp.logout();
update orders set created_at = now() - interval '70 seconds' where id = :'order3';
select public.process_order_timers();
select pg_temp.login(:SUP1);
select public.support_claim_order(:'order3');
select public.support_log_call(:'order3', 'customer', 'customer_requested_cancel', 'العميل مش عايز يستنى');
select public.support_cancel_order(:'order3', 'المحل مبيردش');
select pg_temp.check((select status from orders where id = :'order3') = 'CANCELLED', 'support cancelled at customer request');
select pg_temp.check((select cancelled_by_role from orders where id = :'order3') = 'support', 'cancel attributed to support');
select pg_temp.logout();

-- ------------------------------------------------------------ reports & admin
select pg_temp.login(:ADMIN);
select pg_temp.check((public.admin_dashboard() ->> 'orders_total')::int = 3, 'admin dashboard counts');
select pg_temp.check((public.admin_dashboard() ->> 'commission_due')::numeric = 6.78, 'commission due');
select pg_temp.check((select level from public.merchant_performance() where shop_id = :'shop_id') = 'unreliable',
  'merchant with escalations + unanswered order scored unreliable');
select pg_temp.check((select calls from public.employee_performance() where employee_id = :SUP1) = 3, 'employee performance counts calls');
select public.admin_settle_commissions(:'shop_id', 'cash', 'إيصال 1');
select pg_temp.check((select status from commissions where order_id = :'order1') = 'paid', 'commissions settled manually');
select public.admin_update_setting('order_timers', '{"reminder_seconds":20,"escalation_seconds":45,"supervisor_seconds":120,"lock_minutes":5}');
select pg_temp.expect_error($$select public.admin_update_setting('order_timers', '{"reminder_seconds":50,"escalation_seconds":45,"supervisor_seconds":120}')$$, '%INVALID_TIMERS%');
select pg_temp.check((select count(*) from audit_logs where action in ('update_setting','settle_commissions','set_shop_status')) >= 3, 'admin actions audited');
select public.admin_set_suspended(:CUST2, true);
select pg_temp.logout();

select pg_temp.login(:CUST2);
select pg_temp.expect_error(format($$select public.place_order(%L, '[{"product_id":"%s","quantity":1}]', 'pickup', gen_random_uuid())$$,
  :'shop_id', :'p_oil'), '%ACCOUNT_SUSPENDED%');
select pg_temp.expect_error($$update profiles set is_suspended = false where id = auth.uid()$$, '%FORBIDDEN_FIELD%');
select pg_temp.logout();

-- internal helpers are not callable from the API
select pg_temp.login(:CUST);
select pg_temp.expect_error(format($$select public._notify(%L, 'x', 'spam', 'spam')$$, :CUST), '%permission denied%');
select pg_temp.expect_error(format($$select public._change_order_status(%L, 'CANCELLED', 'admin')$$, :'order1'), '%permission denied%');
select pg_temp.expect_error($$select public.admin_dashboard()$$, '%FORBIDDEN_ADMIN_ONLY%');
select pg_temp.expect_error($$select public.process_housekeeping()$$, '%permission denied%');
select pg_temp.expect_error($$insert into notifications(user_id, type, title) values (auth.uid(), 'x', 'y')$$, '%row-level security%');
select pg_temp.logout();

-- subscriptions: request is never charged; admin activates after manual payment
select pg_temp.login(:MERCH);
select (public.merchant_request_subscription(:'shop_id', (select id from subscription_plans where code = 'basic'), 2)).id as sub1 \gset
select pg_temp.check((select status from subscriptions where id = :'sub1') = 'pending_payment', 'subscription waits for payment');
select pg_temp.logout();
select pg_temp.login(:ADMIN);
select public.admin_activate_subscription(:'sub1', 'instapay', 'REF-123');
select pg_temp.check((select status from subscriptions where id = :'sub1') = 'active', 'subscription activated');
select pg_temp.check((public.admin_dashboard() ->> 'subscription_revenue')::numeric = 300, 'subscription revenue recorded');
select pg_temp.logout();

select 'ORDER LIFECYCLE TESTS PASSED' as result;
