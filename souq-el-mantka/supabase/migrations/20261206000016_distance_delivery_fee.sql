-- Delivery fee by distance.
--   fee = base fee (covers the first base_km) + per_km for every extra started km
-- Shops delivering themselves set base fee / base km / per km in their settings;
-- platform-delivered shops use the platform values in app_settings 'delivery'.
-- per_km = 0 keeps the old flat fee, so nothing changes until a price per km is set.
-- Distance = straight line from the shop to the customer's pin x road factor (1.3),
-- because streets are never a straight line. Computed on the server only.
-- Idempotent.

alter table public.shops add column if not exists delivery_base_km numeric(6,2) not null default 2;
alter table public.shops add column if not exists delivery_per_km numeric(10,2) not null default 0;
do $$ begin
  alter table public.shops add constraint shops_delivery_km_check check (delivery_base_km >= 0 and delivery_per_km >= 0 and delivery_per_km <= 1000);
exception when duplicate_object then null; end $$;
alter table public.orders add column if not exists delivery_km numeric(7,2);

-- platform defaults (existing values win)
update public.app_settings
   set value = jsonb_build_object('base_km', 2, 'per_km', 0, 'courier_per_km', 0, 'road_factor', 1.3) || value
 where key = 'delivery';

-- road distance estimate in km (null when either point is unknown)
create or replace function public.delivery_km(p_shop public.shops, p_lat double precision, p_lng double precision)
returns numeric language sql stable security definer set search_path = public as $$
  select case when p_lat is null or p_lng is null or p_shop.lat is null or p_shop.lng is null then null
    else round((6371 * 2 * asin(sqrt(power(sin(radians(p_shop.lat - p_lat) / 2), 2)
           + cos(radians(p_lat)) * cos(radians(p_shop.lat)) * power(sin(radians(p_shop.lng - p_lng) / 2), 2)))
           * public.setting_num('delivery', 'road_factor', 1.3))::numeric, 1)
  end
$$;

-- pricing used for a shop: base fee, km included, price per extra km
create or replace function public.delivery_pricing(p_shop public.shops)
returns jsonb language sql stable security definer set search_path = public as $$
  select case when p_shop.delivery_mode = 'platform' then jsonb_build_object(
      'base_fee', public.setting_num('delivery', 'platform_fee', p_shop.delivery_fee),
      'base_km', public.setting_num('delivery', 'base_km', 2),
      'per_km', public.setting_num('delivery', 'per_km', 0))
    else jsonb_build_object('base_fee', p_shop.delivery_fee, 'base_km', p_shop.delivery_base_km, 'per_km', p_shop.delivery_per_km) end
$$;

-- fee for a customer point. p_strict: null when the fee depends on distance but
-- the customer location is unknown (place_order then asks for the location).
create or replace function public.delivery_fee_for(p_shop public.shops, p_lat double precision, p_lng double precision, p_strict boolean default false)
returns numeric language plpgsql stable security definer set search_path = public as $$
declare pr jsonb := public.delivery_pricing(p_shop); v_km numeric := public.delivery_km(p_shop, p_lat, p_lng);
  v_base numeric := (pr ->> 'base_fee')::numeric; v_per numeric := (pr ->> 'per_km')::numeric;
begin
  if coalesce(v_per, 0) = 0 then return v_base; end if;
  if v_km is null then return case when p_strict and p_shop.lat is not null then null else v_base end; end if;
  return v_base + v_per * ceil(greatest(0, v_km - (pr ->> 'base_km')::numeric));
end $$;

-- for the cart: what this customer pays for delivery from this shop
create or replace function public.delivery_quote(p_shop uuid, p_lat double precision default null, p_lng double precision default null)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare s public.shops;
begin
  select * into s from public.shops where id = p_shop and (status = 'approved' or id in (select public.my_shop_ids()) or public.is_admin());
  if not found then raise exception 'SHOP_NOT_FOUND' using errcode = 'P0002'; end if;
  return public.delivery_pricing(s) || jsonb_build_object(
    'km', public.delivery_km(s, p_lat, p_lng),
    'fee', public.delivery_fee_for(s, p_lat, p_lng),
    'distance_based', coalesce((public.delivery_pricing(s) ->> 'per_km')::numeric, 0) > 0 and s.lat is not null);
end $$;
grant execute on function public.delivery_quote(uuid, double precision, double precision) to anon, authenticated;

-- remember the distance on each delivery order (shown to merchant / courier, used for courier pay)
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
drop trigger if exists orders_delivery_km on public.orders;
create trigger orders_delivery_km before insert on public.orders for each row execute function public.tg_order_delivery_km();

-- place_order charges the distance fee; assign_courier pays the courier per extra km too
do $$
declare d text; f text;
begin
  select pg_get_functiondef(p.oid) into d from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public' and p.proname = 'place_order';
  if position('delivery_fee_for' in d) = 0 then
    f := replace(d,
      'v_fee := case when v_platform then public.setting_num(''delivery'', ''platform_fee'', v_shop.delivery_fee) else v_shop.delivery_fee end;',
      'v_fee := public.delivery_fee_for(v_shop, p_delivery_lat, p_delivery_lng, true);
    if v_fee is null then raise exception ''LOCATION_REQUIRED''; end if;');
    if f = d then raise exception 'distance fee: place_order fee line not found'; end if;
    execute f;
  end if;

  select pg_get_functiondef(p.oid) into d from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public' and p.proname = 'assign_courier';
  if d is not null and position('courier_per_km' in d) = 0 then
    f := replace(d,
      'courier_fee = public.setting_num(''delivery'', ''courier_pay'', 10)',
      'courier_fee = public.setting_num(''delivery'', ''courier_pay'', 10)
           + public.setting_num(''delivery'', ''courier_per_km'', 0) * ceil(greatest(0, coalesce(delivery_km, 0) - public.setting_num(''delivery'', ''base_km'', 2)))');
    if f = d then raise exception 'distance fee: assign_courier pay line not found'; end if;
    execute f;
  end if;
end $$;

-- home / category cards show the fee for the customer's location
create or replace function public.nearby_shops(p_lat double precision default null, p_lng double precision default null, p_city_id bigint default null,
  p_neighborhood_id bigint default null, p_category_id bigint default null, p_search text default null, p_limit integer default 50)
returns table(id uuid, name text, name_en text, description text, logo_url text, cover_url text, category_id bigint, city_id bigint,
  neighborhood_id bigint, address text, phone text, lat double precision, lng double precision, rating_avg numeric, rating_count integer,
  offers_delivery boolean, offers_pickup boolean, delivery_fee numeric, min_order numeric, is_featured boolean, open_now boolean, distance_km double precision)
language sql stable security definer set search_path = public as $function$
  select s.id, s.name, s.name_en, s.description, s.logo_url, s.cover_url,
         s.category_id, s.city_id, s.neighborhood_id, s.address, s.phone,
         s.lat, s.lng, s.rating_avg, s.rating_count,
         s.offers_delivery, s.offers_pickup, public.delivery_fee_for(s, p_lat, p_lng), s.min_order,
         (s.is_featured and (s.featured_until is null or s.featured_until > now())) as is_featured,
         public.is_open_now(s) as open_now,
         case when p_lat is null or p_lng is null or s.lat is null or s.lng is null then null
              else 6371 * 2 * asin(sqrt(power(sin(radians(s.lat - p_lat) / 2), 2)
                   + cos(radians(p_lat)) * cos(radians(s.lat)) * power(sin(radians(s.lng - p_lng) / 2), 2)))
         end as distance_km
  from public.shops s
  join public.merchants m on m.id = s.merchant_id and m.status = 'approved'
  where s.status = 'approved'
    and (p_city_id is null or s.city_id = p_city_id)
    and (p_neighborhood_id is null or s.neighborhood_id = p_neighborhood_id)
    and (p_category_id is null or s.category_id = p_category_id)
    and (p_search is null or p_search = '' or s.name ilike '%' || p_search || '%'
         or s.name_en ilike '%' || p_search || '%' or s.description ilike '%' || p_search || '%')
  order by (s.is_featured and (s.featured_until is null or s.featured_until > now())) desc,
           public.is_open_now(s) desc,
           distance_km asc nulls last,
           s.rating_avg desc
  limit least(greatest(p_limit, 1), 200)
$function$;
