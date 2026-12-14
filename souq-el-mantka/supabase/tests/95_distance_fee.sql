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
insert into route_cache(shop_id, lat, lng, shop_lat, shop_lng, km) values (:'shop_id', 24.5036, 32.9465, 24.4766, 32.9465, 4.6)
  on conflict (shop_id, lat, lng) do update set km = 4.6, created_at = now();
select pg_temp.check((public.delivery_quote(:'shop_id', 24.5036, 32.9465) ->> 'km')::numeric = 4.6, 'flat-fee shop still tells the customer the distance');

update shops set delivery_per_km = 3 where id = :'shop_id';
-- a road route already known for point A: 4.6 km -> 10 + ceil(2.6) * 3 = 19
insert into route_cache(shop_id, lat, lng, shop_lat, shop_lng, km) values (:'shop_id', 24.5036, 32.9465, 24.4766, 32.9465, 4.6)
  on conflict (shop_id, lat, lng) do update set km = 4.6, created_at = now();
select pg_temp.check((public.delivery_quote(:'shop_id', 24.5036, 32.9465) ->> 'source') = 'road', 'known route is used');
select pg_temp.check((public.delivery_quote(:'shop_id', 24.5036, 32.9465) ->> 'km')::numeric = 4.6, 'road km from the route, no multiplier');
select pg_temp.check((public.delivery_quote(:'shop_id', 24.5036, 32.9465) ->> 'fee')::numeric = 19, 'fee = base + per extra km');
select pg_temp.check((public.delivery_quote(:'shop_id') ->> 'fee')::numeric = 10, 'no location: base fee');

-- unknown point B: routing service if available, else the straight line between the pins (3.0 km)
select exists (select 1 from pg_extension where extname = 'http') as has_http \gset
select public.delivery_quote(:'shop_id', 24.5037, 32.9466) as qb \gset
select pg_temp.check(case when :'has_http' then (:'qb'::jsonb ->> 'source') = 'road'
  else (:'qb'::jsonb ->> 'source') = 'straight' and (:'qb'::jsonb ->> 'km')::numeric = 3.0 end, 'unknown point: routed, or straight line without multiplier');

-- shop cards never call the routing service: cached point shows the fee, unknown point shows "from"
select pg_temp.check((select delivery_fee = 19 and not delivery_from from public.nearby_shops(24.5036, 32.9465) where id = :'shop_id'), 'card uses the known route');
select pg_temp.check((select delivery_fee = 10 and delivery_from from public.nearby_shops(24.6, 32.9) where id = :'shop_id'), 'card shows "from" for an unknown route');

select pg_temp.login(:CUST);
select pg_temp.expect_error(format($$select public.place_order(%L, jsonb_build_array(jsonb_build_object('product_id', %L, 'quantity', 1)), 'delivery', gen_random_uuid(), 'x')$$,
  :'shop_id', :'prod'), '%LOCATION_REQUIRED%');
select (public.place_order(:'shop_id', jsonb_build_array(jsonb_build_object('product_id', :'prod', 'quantity', 1)), 'delivery', gen_random_uuid(),
  'شارع النيل', 24.5036, 32.9465) ->> 'id') as ord \gset
select pg_temp.logout();
select pg_temp.check((select delivery_fee from orders where id = :'ord') = 19, 'order charged the road-distance fee');
select pg_temp.check((select delivery_km from orders where id = :'ord') = 4.6, 'order keeps the road distance');

-- platform pricing comes from settings: 15 + ceil(4.6 - 3) * 5 = 25
update shops set delivery_mode = 'platform' where id = :'shop_id';
update app_settings set value = value || '{"platform_fee": 15, "base_km": 3, "per_km": 5}' where key = 'delivery';
select pg_temp.check((public.delivery_quote(:'shop_id', 24.5036, 32.9465) ->> 'fee')::numeric = 25, 'platform pricing by road distance');
update app_settings set value = value || '{"per_km": 0}' where key = 'delivery';
update shops set delivery_mode = 'self', delivery_per_km = 0 where id = :'shop_id';
