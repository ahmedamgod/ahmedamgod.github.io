-- Delivery fee by distance: quote, place_order charge, location required, flat fallback.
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
update shops set is_open = true, working_hours = '{}'::jsonb, delivery_mode = 'self', offers_delivery = true, min_order = 0,
  lat = 24.4766, lng = 32.9465, delivery_fee = 10, delivery_base_km = 2, delivery_per_km = 0 where id = :'shop_id';

-- flat fee while price per km is 0
select pg_temp.check((public.delivery_quote(:'shop_id', 24.5036, 32.9465) ->> 'fee')::numeric = 10, 'flat fee when per km is 0');

update shops set delivery_per_km = 3 where id = :'shop_id';
-- ~3 km straight north = 3.9 km by road -> 2 extra started km -> 10 + 2*3
select pg_temp.check((public.delivery_quote(:'shop_id', 24.5036, 32.9465) ->> 'km')::numeric between 3.8 and 4.0, 'road distance about 3.9 km');
select pg_temp.check((public.delivery_quote(:'shop_id', 24.5036, 32.9465) ->> 'fee')::numeric = 16, 'fee = base + per km for extra km');
select pg_temp.check((public.delivery_quote(:'shop_id', 24.4770, 32.9466) ->> 'fee')::numeric = 10, 'near the shop pays the base fee');
select pg_temp.check((public.delivery_quote(:'shop_id') ->> 'fee')::numeric = 10, 'no location: quote shows the base fee');

select pg_temp.login(:CUST);
select pg_temp.expect_error(format($$select public.place_order(%L, jsonb_build_array(jsonb_build_object('product_id', %L, 'quantity', 1)), 'delivery', gen_random_uuid(), 'x')$$,
  :'shop_id', :'prod'), '%LOCATION_REQUIRED%');
select (public.place_order(:'shop_id', jsonb_build_array(jsonb_build_object('product_id', :'prod', 'quantity', 1)), 'delivery', gen_random_uuid(),
  'شارع النيل', 24.5036, 32.9465) ->> 'id') as ord \gset
select pg_temp.logout();
select pg_temp.check((select delivery_fee from orders where id = :'ord') = 16, 'order charged the distance fee');
select pg_temp.check((select delivery_km from orders where id = :'ord') between 3.8 and 4.0, 'order keeps the distance');

-- platform pricing comes from settings
update shops set delivery_mode = 'platform' where id = :'shop_id';
update app_settings set value = value || '{"platform_fee": 15, "base_km": 3, "per_km": 5}' where key = 'delivery';
select pg_temp.check((public.delivery_quote(:'shop_id', 24.5036, 32.9465) ->> 'fee')::numeric = 20, 'platform: 15 + 1 extra km x 5');
update app_settings set value = value || '{"per_km": 0}' where key = 'delivery';
update shops set delivery_mode = 'self', delivery_per_km = 0 where id = :'shop_id';
