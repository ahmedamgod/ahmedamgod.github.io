-- Real road distance for the delivery fee (replaces the straight line x 1.3 estimate).
-- The database asks OSRM (OpenStreetMap routing, free, no key) for the driving
-- route from the shop pin to the customer pin, through the `http` extension.
-- Results are cached per shop and customer point (~11 m), so a customer who
-- opens the cart and then orders triggers one request only.
-- If the routing service can't be reached, the straight-line distance between
-- the two pins is used (no multiplier) and the quote says so (source = 'straight').
-- Idempotent.

do $$ begin
  create schema if not exists extensions;
  create extension if not exists http with schema extensions;
exception when others then raise notice 'http extension unavailable (%), straight-line fallback only', sqlerrm;
end $$;

create table if not exists public.route_cache (
  shop_id    uuid not null references public.shops(id) on delete cascade,
  lat        numeric(8,4) not null,
  lng        numeric(8,4) not null,
  shop_lat   numeric(8,4) not null,
  shop_lng   numeric(8,4) not null,
  km         numeric(7,2) not null,
  created_at timestamptz not null default now(),
  primary key (shop_id, lat, lng)
);
alter table public.route_cache enable row level security;   -- server functions only

-- driving distance in km between two points from OSRM; null when unavailable
create or replace function public.route_km(p_from_lat double precision, p_from_lng double precision, p_to_lat double precision, p_to_lng double precision)
returns numeric language plpgsql volatile security definer set search_path = public as $$
declare v_schema text; v_status int; v_body text; v_km numeric;
begin
  select n.nspname into v_schema from pg_extension e join pg_namespace n on n.oid = e.extnamespace where e.extname = 'http';
  if v_schema is null then return null; end if;
  begin
    execute format('select %I.http_set_curlopt(%L, %L)', v_schema, 'CURLOPT_TIMEOUT_MS', '4000');
    execute format('select status, content from %I.http_get($1)', v_schema) into v_status, v_body
      using format('https://router.project-osrm.org/route/v1/driving/%s,%s;%s,%s?overview=false&alternatives=false',
                   round(p_from_lng::numeric, 6), round(p_from_lat::numeric, 6), round(p_to_lng::numeric, 6), round(p_to_lat::numeric, 6));
    if v_status = 200 and (v_body::jsonb ->> 'code') = 'Ok' then
      v_km := round((v_body::jsonb -> 'routes' -> 0 ->> 'distance')::numeric / 1000, 1);
    end if;
  exception when others then
    return null;
  end;
  return v_km;
end $$;
revoke all on function public.route_km(double precision, double precision, double precision, double precision) from public, anon, authenticated;

-- straight line between the pins, km (no multiplier)
create or replace function public.straight_km(p_lat1 double precision, p_lng1 double precision, p_lat2 double precision, p_lng2 double precision)
returns numeric language sql immutable as $$
  select round((6371 * 2 * asin(sqrt(power(sin(radians(p_lat2 - p_lat1) / 2), 2)
         + cos(radians(p_lat1)) * cos(radians(p_lat2)) * power(sin(radians(p_lng2 - p_lng1) / 2), 2))))::numeric, 1)
$$;

-- distance for a delivery: {km, source: road | straight}; p_cached_only never calls the routing service
create or replace function public.delivery_route(p_shop public.shops, p_lat double precision, p_lng double precision, p_cached_only boolean default false)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare v_lat numeric := round(p_lat::numeric, 4); v_lng numeric := round(p_lng::numeric, 4); v_km numeric;
begin
  if p_lat is null or p_lng is null or p_shop.lat is null or p_shop.lng is null then return jsonb_build_object('km', null, 'source', null); end if;
  select km into v_km from public.route_cache
   where shop_id = p_shop.id and lat = v_lat and lng = v_lng
     and shop_lat = round(p_shop.lat::numeric, 4) and shop_lng = round(p_shop.lng::numeric, 4)
     and created_at > now() - interval '90 days';
  if v_km is not null then return jsonb_build_object('km', v_km, 'source', 'road'); end if;
  if p_cached_only then return jsonb_build_object('km', null, 'source', null); end if;
  v_km := public.route_km(p_shop.lat, p_shop.lng, p_lat, p_lng);
  if v_km is not null then
    insert into public.route_cache(shop_id, lat, lng, shop_lat, shop_lng, km)
    values (p_shop.id, v_lat, v_lng, round(p_shop.lat::numeric, 4), round(p_shop.lng::numeric, 4), v_km)
    on conflict (shop_id, lat, lng) do update set km = excluded.km, shop_lat = excluded.shop_lat, shop_lng = excluded.shop_lng, created_at = now();
    return jsonb_build_object('km', v_km, 'source', 'road');
  end if;
  return jsonb_build_object('km', public.straight_km(p_shop.lat, p_shop.lng, p_lat, p_lng), 'source', 'straight');
end $$;

create or replace function public.delivery_km(p_shop public.shops, p_lat double precision, p_lng double precision)
returns numeric language sql volatile security definer set search_path = public as $$
  select (public.delivery_route(p_shop, p_lat, p_lng) ->> 'km')::numeric
$$;

create or replace function public.fee_for_km(p_shop public.shops, p_km numeric)
returns numeric language plpgsql stable security definer set search_path = public as $$
declare pr jsonb := public.delivery_pricing(p_shop); v_per numeric := coalesce((pr ->> 'per_km')::numeric, 0);
begin
  if v_per = 0 or p_km is null then return (pr ->> 'base_fee')::numeric; end if;
  return (pr ->> 'base_fee')::numeric + v_per * ceil(greatest(0, p_km - (pr ->> 'base_km')::numeric));
end $$;

create or replace function public.delivery_fee_for(p_shop public.shops, p_lat double precision, p_lng double precision, p_strict boolean default false)
returns numeric language plpgsql volatile security definer set search_path = public as $$
declare v_per numeric := coalesce((public.delivery_pricing(p_shop) ->> 'per_km')::numeric, 0); v_km numeric;
begin
  if v_per = 0 then return public.fee_for_km(p_shop, null); end if;
  v_km := public.delivery_km(p_shop, p_lat, p_lng);
  if v_km is null and p_strict and p_shop.lat is not null then return null; end if;
  return public.fee_for_km(p_shop, v_km);
end $$;

create or replace function public.delivery_quote(p_shop uuid, p_lat double precision default null, p_lng double precision default null)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare s public.shops; r jsonb; pr jsonb;
begin
  select * into s from public.shops where id = p_shop and (status = 'approved' or id in (select public.my_shop_ids()) or public.is_admin());
  if not found then raise exception 'SHOP_NOT_FOUND' using errcode = 'P0002'; end if;
  pr := public.delivery_pricing(s);
  if coalesce((pr ->> 'per_km')::numeric, 0) > 0 then r := public.delivery_route(s, p_lat, p_lng);
  else r := jsonb_build_object('km', null, 'source', null); end if;
  return pr || r || jsonb_build_object(
    'fee', public.fee_for_km(s, (r ->> 'km')::numeric),
    'distance_based', coalesce((pr ->> 'per_km')::numeric, 0) > 0 and s.lat is not null);
end $$;
grant execute on function public.delivery_quote(uuid, double precision, double precision) to anon, authenticated;

-- orders: keep the road distance (cache is warm from the cart quote)
create or replace function public.tg_order_delivery_km()
returns trigger language plpgsql security definer set search_path = public as $$
declare s public.shops;
begin
  if new.fulfillment = 'delivery' and new.delivery_km is null and new.delivery_lat is not null then
    select * into s from public.shops where id = new.shop_id;
    new.delivery_km := public.delivery_km(s, new.delivery_lat, new.delivery_lng);
  end if;
  return new;
end $$;

-- cards: only already-known routes (no routing calls while listing shops);
-- delivery_from = true means "from <base fee>", the exact fee shows in the shop / cart
drop function if exists public.nearby_shops(double precision, double precision, bigint, bigint, bigint, text, integer);
create function public.nearby_shops(p_lat double precision default null, p_lng double precision default null, p_city_id bigint default null,
  p_neighborhood_id bigint default null, p_category_id bigint default null, p_search text default null, p_limit integer default 50)
returns table(id uuid, name text, name_en text, description text, logo_url text, cover_url text, category_id bigint, city_id bigint,
  neighborhood_id bigint, address text, phone text, lat double precision, lng double precision, rating_avg numeric, rating_count integer,
  offers_delivery boolean, offers_pickup boolean, delivery_fee numeric, min_order numeric, is_featured boolean, open_now boolean,
  distance_km double precision, delivery_from boolean)
language sql volatile security definer set search_path = public as $function$
  select s.id, s.name, s.name_en, s.description, s.logo_url, s.cover_url,
         s.category_id, s.city_id, s.neighborhood_id, s.address, s.phone,
         s.lat, s.lng, s.rating_avg, s.rating_count,
         s.offers_delivery, s.offers_pickup, public.fee_for_km(s, r.km), s.min_order,
         (s.is_featured and (s.featured_until is null or s.featured_until > now())),
         public.is_open_now(s),
         d.distance_km,
         coalesce((public.delivery_pricing(s) ->> 'per_km')::numeric, 0) > 0 and s.lat is not null and r.km is null
  from public.shops s
  join public.merchants m on m.id = s.merchant_id and m.status = 'approved'
  cross join lateral (select (public.delivery_route(s, p_lat, p_lng, true) ->> 'km')::numeric as km) r
  cross join lateral (select case when p_lat is null or p_lng is null or s.lat is null or s.lng is null then null
              else 6371 * 2 * asin(sqrt(power(sin(radians(s.lat - p_lat) / 2), 2)
                   + cos(radians(p_lat)) * cos(radians(s.lat)) * power(sin(radians(s.lng - p_lng) / 2), 2)))
         end as distance_km) d
  where s.status = 'approved'
    and (p_city_id is null or s.city_id = p_city_id)
    and (p_neighborhood_id is null or s.neighborhood_id = p_neighborhood_id)
    and (p_category_id is null or s.category_id = p_category_id)
    and (p_search is null or p_search = '' or s.name ilike '%' || p_search || '%'
         or s.name_en ilike '%' || p_search || '%' or s.description ilike '%' || p_search || '%')
  order by (s.is_featured and (s.featured_until is null or s.featured_until > now())) desc,
           public.is_open_now(s) desc,
           d.distance_km asc nulls last,
           s.rating_avg desc
  limit least(greatest(p_limit, 1), 200)
$function$;
grant execute on function public.nearby_shops(double precision, double precision, bigint, bigint, bigint, text, integer) to anon, authenticated;

-- admin: test the routing service now (also run once below); result readable in app_settings 'routing'
create or replace function public.admin_check_routing()
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare k numeric; v jsonb;
begin
  if auth.uid() is not null and not public.is_admin() then raise exception 'FORBIDDEN' using errcode = '42501'; end if;
  -- Kom Ombo centre to a point 3 km north
  k := public.route_km(24.4766, 32.9465, 24.5036, 32.9465);
  v := jsonb_build_object('ok', k is not null, 'sample_km', k, 'straight_km', public.straight_km(24.4766, 32.9465, 24.5036, 32.9465),
         'provider', 'OSRM (router.project-osrm.org)', 'checked_at', now(),
         'http_extension', exists (select 1 from pg_extension where extname = 'http'));
  insert into public.app_settings(key, value, description) values ('routing', v, 'Road distance service status')
  on conflict (key) do update set value = excluded.value, updated_at = now();
  return v;
end $$;
grant execute on function public.admin_check_routing() to authenticated;
select public.admin_check_routing();
