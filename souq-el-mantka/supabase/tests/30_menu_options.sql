-- Restaurant menus: sections, sizes/add-ons with server-side pricing, prep time, emergency phone.
\set ON_ERROR_STOP 1
\set ADMIN  '''aaaaaaaa-0000-0000-0000-000000000001'''
\set MERCH  '''aaaaaaaa-0000-0000-0000-000000000002'''
\set CUST   '''aaaaaaaa-0000-0000-0000-000000000003'''
\set SUP1   '''aaaaaaaa-0000-0000-0000-000000000005'''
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

select id as shop_id from shops where name = 'سوبر ماركت الخير' \gset

-- merchant builds a menu: section + shawarma with size (required) and extras (max 2)
select pg_temp.login(:MERCH);
update shops set prep_minutes = 20 where id = :'shop_id';
update merchants set backup_phone = '201011111111' where user_id = auth.uid();
insert into menu_sections(shop_id, name, sort_order) values (:'shop_id', 'سندوتشات', 1) returning id as sec \gset
insert into products(shop_id, name, price, section_id) values (:'shop_id', 'شاورما فراخ', 40, :'sec') returning id as shaw \gset
update inventory set quantity = 3 where product_id = :'shaw';
insert into product_option_groups(product_id, name, type, required, sort_order) values (:'shaw', 'الحجم', 'single', true, 1) returning id as g_size \gset
insert into product_options(group_id, name, price_delta, sort_order) values (:'g_size', 'وسط', 0, 1) returning id as o_med \gset
insert into product_options(group_id, name, price_delta, sort_order) values (:'g_size', 'كبير', 15, 2) returning id as o_large \gset
insert into product_option_groups(product_id, name, type, required, max_select, sort_order) values (:'shaw', 'إضافات', 'multi', false, 2, 2) returning id as g_ext \gset
insert into product_options(group_id, name, price_delta, sort_order) values (:'g_ext', 'جبنة', 5, 1) returning id as o_cheese \gset
insert into product_options(group_id, name, price_delta, sort_order) values (:'g_ext', 'بطاطس', 10, 2) returning id as o_fries \gset
insert into product_options(group_id, name, price_delta, sort_order, is_available) values (:'g_ext', 'هالبينو', 3, 3, false) returning id as o_jal \gset
select pg_temp.logout();

-- another merchant cannot touch this menu or reuse the section
select pg_temp.login(:MERCH2);
select pg_temp.expect_error(format($$insert into menu_sections(shop_id, name) values (%L, 'x')$$, :'shop_id'), '%row-level security%');
select pg_temp.expect_error(format($$insert into product_options(group_id, name) values (%L, 'x')$$, :'g_size'), '%row-level security%');
select pg_temp.logout();
select pg_temp.login(:MERCH);
insert into products(shop_id, name, price) values (:'shop_id', 'بيبسي', 10) returning id as pepsi \gset
select pg_temp.logout();

set role anon;
select pg_temp.check((select count(*) from menu_sections where shop_id = :'shop_id') = 1, 'anon sees menu sections');
select pg_temp.check((select count(*) from product_options where group_id = :'g_size') = 2, 'anon sees options');
reset role;

select pg_temp.login(:CUST);
-- required size missing
select pg_temp.expect_error(format($$select public.place_order(%L, '[{"product_id":"%s","quantity":1}]', 'pickup', gen_random_uuid())$$, :'shop_id', :'shaw'), '%OPTION_REQUIRED%');
-- two sizes in a single-choice group
select pg_temp.expect_error(format($$select public.place_order(%L, '[{"product_id":"%s","quantity":1,"options":["%s","%s"]}]', 'pickup', gen_random_uuid())$$, :'shop_id', :'shaw', :'o_med', :'o_large'), '%OPTION_SINGLE%');
-- unavailable option / option of another product
select pg_temp.expect_error(format($$select public.place_order(%L, '[{"product_id":"%s","quantity":1,"options":["%s","%s"]}]', 'pickup', gen_random_uuid())$$, :'shop_id', :'shaw', :'o_med', :'o_jal'), '%OPTION_INVALID%');
select pg_temp.expect_error(format($$select public.place_order(%L, '[{"product_id":"%s","quantity":1,"options":["%s"]}]', 'pickup', gen_random_uuid())$$, :'shop_id', :'pepsi', :'o_med'), '%OPTION_INVALID%');
-- stock counts all combinations together (stock 3)
select pg_temp.expect_error(format($$select public.place_order(%L, '[{"product_id":"%s","quantity":2,"options":["%s"]},{"product_id":"%s","quantity":2,"options":["%s"]}]', 'pickup', gen_random_uuid())$$,
  :'shop_id', :'shaw', :'o_med', :'shaw', :'o_large'), '%INSUFFICIENT_STOCK%');
-- valid order: 1 large + cheese + fries (40+15+5+10 = 70) and 2 medium plain (2×40 = 80) and a pepsi (10)
select (public.place_order(:'shop_id', jsonb_build_array(
    jsonb_build_object('product_id', :'shaw', 'quantity', 1, 'options', jsonb_build_array(:'o_fries', :'o_large', :'o_cheese')),
    jsonb_build_object('product_id', :'shaw', 'quantity', 2, 'options', jsonb_build_array(:'o_med')),
    jsonb_build_object('product_id', :'pepsi', 'quantity', 1, 'price', 0)),
  'pickup', gen_random_uuid()) ->> 'id') as ord \gset
select pg_temp.check((select subtotal from orders where id = :'ord') = 160, 'option prices added on the server (70 + 80 + 10)');
select pg_temp.check((select count(*) from order_items where order_id = :'ord') = 3, 'one line per option combination');
select pg_temp.check((select options_text from order_items where order_id = :'ord' and unit_price = 70) = 'كبير، جبنة، بطاطس', 'options text snapshot in menu order');
select pg_temp.check((select prep_minutes from orders where id = :'ord') = 20, 'shop prep time copied to the order');
select pg_temp.logout();
select pg_temp.check((select quantity from inventory where product_id = :'shaw') = 0, 'stock decremented across combinations');

-- merchant accepts with a custom prep time → ETA + customer notified
select pg_temp.login(:MERCH);
select pg_temp.expect_error(format($$select public.merchant_respond_order(%L, true, null, 500)$$, :'ord'), '%INVALID_PREP_TIME%');
select public.merchant_respond_order(:'ord', true, null, 25);
select pg_temp.logout();
select pg_temp.check((select prep_minutes = 25 and estimated_ready_at > now() + interval '24 minutes' from orders where id = :'ord'), 'ETA set from the chosen prep time');
select pg_temp.check((select count(*) from notifications where type = 'order_eta' and user_id = :CUST) = 1, 'customer told when the order will be ready');

-- emergency phone is staff-only
set role anon;
select pg_temp.check((select count(*) from merchants where backup_phone is not null) = 0, 'anon cannot read the emergency phone');
reset role;
select pg_temp.login(:CUST);
select pg_temp.check((select count(*) from merchants) = 0, 'customers cannot read merchant rows');
select pg_temp.logout();
select pg_temp.login(:SUP1);
select pg_temp.check((select count(*) from public.control_center_queue('active')) >= 0, 'queue works with options summary');
select pg_temp.logout();
