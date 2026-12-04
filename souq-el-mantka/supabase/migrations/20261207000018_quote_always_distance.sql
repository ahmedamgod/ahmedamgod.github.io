-- The cart shows the customer how far they are from the shop while they pick
-- their location, so the quote computes the road distance whenever both pins
-- are known, not only for shops that price by distance. The fee is unchanged
-- (flat shops still pay the base fee). Idempotent.
create or replace function public.delivery_quote(p_shop uuid, p_lat double precision default null, p_lng double precision default null)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare s public.shops; r jsonb; pr jsonb;
begin
  select * into s from public.shops where id = p_shop and (status = 'approved' or id in (select public.my_shop_ids()) or public.is_admin());
  if not found then raise exception 'SHOP_NOT_FOUND' using errcode = 'P0002'; end if;
  pr := public.delivery_pricing(s);
  r := public.delivery_route(s, p_lat, p_lng);
  return pr || r || jsonb_build_object(
    'fee', public.fee_for_km(s, (r ->> 'km')::numeric),
    'distance_based', coalesce((pr ->> 'per_km')::numeric, 0) > 0 and s.lat is not null,
    'shop_located', s.lat is not null);
end $$;
grant execute on function public.delivery_quote(uuid, double precision, double precision) to anon, authenticated;
