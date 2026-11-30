-- =====================================================================
-- Migration 2: helpers, auth hooks, guards, notifications
-- All privileged logic is SECURITY DEFINER with a fixed search_path and
-- validates the caller explicitly.
-- =====================================================================

-- ---------------------------------------------------------------- settings
create or replace function public.setting(p_key text)
returns jsonb language sql stable security definer set search_path = public as $$
  select value from public.app_settings where key = p_key
$$;

create or replace function public.setting_num(p_key text, p_field text, p_default numeric)
returns numeric language sql stable security definer set search_path = public as $$
  select coalesce((select (value ->> p_field)::numeric from public.app_settings where key = p_key), p_default)
$$;

create or replace function public.server_now()
returns timestamptz language sql stable as $$ select now() $$;

-- ---------------------------------------------------------------- roles
create or replace function public.has_role(p_role public.app_role, p_user uuid default auth.uid())
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.user_roles where user_id = p_user and role = p_role)
$$;

create or replace function public.is_admin(p_user uuid default auth.uid())
returns boolean language sql stable security definer set search_path = public as $$
  select public.has_role('super_admin', p_user)
$$;

create or replace function public.is_support(p_user uuid default auth.uid())
returns boolean language sql stable security definer set search_path = public as $$
  select public.is_admin(p_user) or exists (
    select 1 from public.support_employees se
    join public.user_roles r on r.user_id = se.user_id and r.role = 'support'
    where se.user_id = p_user and se.is_active)
$$;

create or replace function public.is_supervisor(p_user uuid default auth.uid())
returns boolean language sql stable security definer set search_path = public as $$
  select public.is_admin(p_user) or exists (
    select 1 from public.support_employees se
    where se.user_id = p_user and se.is_active and se.is_supervisor)
$$;

create or replace function public.my_merchant_id()
returns uuid language sql stable security definer set search_path = public as $$
  select id from public.merchants where user_id = auth.uid()
$$;

create or replace function public.owns_shop(p_shop uuid, p_user uuid default auth.uid())
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.shops s join public.merchants m on m.id = s.merchant_id
                 where s.id = p_shop and m.user_id = p_user)
$$;

create or replace function public.shop_owner(p_shop uuid)
returns uuid language sql stable security definer set search_path = public as $$
  select m.user_id from public.shops s join public.merchants m on m.id = s.merchant_id where s.id = p_shop
$$;

create or replace function public.my_roles()
returns public.app_role[] language sql stable security definer set search_path = public as $$
  select coalesce(array_agg(role order by role), '{}') from public.user_roles where user_id = auth.uid()
$$;

-- Returns the caller id or raises when not authenticated / suspended.
create or replace function public._require_user()
returns uuid language plpgsql stable security definer set search_path = public as $$
declare v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'AUTH_REQUIRED' using errcode = '28000';
  end if;
  if exists (select 1 from public.profiles where id = v_uid and is_suspended) then
    raise exception 'ACCOUNT_SUSPENDED' using errcode = '42501';
  end if;
  return v_uid;
end $$;

create or replace function public._require_admin()
returns uuid language plpgsql stable security definer set search_path = public as $$
declare v_uid uuid := public._require_user();
begin
  if not public.is_admin(v_uid) then
    raise exception 'FORBIDDEN_ADMIN_ONLY' using errcode = '42501';
  end if;
  return v_uid;
end $$;

create or replace function public._require_support()
returns uuid language plpgsql stable security definer set search_path = public as $$
declare v_uid uuid := public._require_user();
begin
  if not public.is_support(v_uid) then
    raise exception 'FORBIDDEN_SUPPORT_ONLY' using errcode = '42501';
  end if;
  return v_uid;
end $$;

-- ---------------------------------------------------------------- audit
create or replace function public._audit(p_action text, p_entity text, p_entity_id text, p_details jsonb default '{}')
returns void language sql security definer set search_path = public as $$
  insert into public.audit_logs(actor_id, action, entity_type, entity_id, details)
  values (auth.uid(), p_action, p_entity, p_entity_id, coalesce(p_details, '{}'))
$$;

-- generic trigger: records admin changes to configuration tables
create or replace function public.tg_audit_admin_change()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is not null and public.is_admin() then
    insert into public.audit_logs(actor_id, action, entity_type, entity_id, details)
    values (auth.uid(), lower(tg_op), tg_table_name,
            coalesce((case when tg_op = 'DELETE' then to_jsonb(old) else to_jsonb(new) end) ->> 'id',
                     (case when tg_op = 'DELETE' then to_jsonb(old) else to_jsonb(new) end) ->> 'key'),
            jsonb_build_object('old', case when tg_op <> 'INSERT' then to_jsonb(old) end,
                               'new', case when tg_op <> 'DELETE' then to_jsonb(new) end));
  end if;
  return coalesce(new, old);
end $$;

create trigger audit_categories after insert or update or delete on public.categories
  for each row execute function public.tg_audit_admin_change();
create trigger audit_plans after insert or update or delete on public.subscription_plans
  for each row execute function public.tg_audit_admin_change();
create trigger audit_ads after insert or update or delete on public.advertisements
  for each row execute function public.tg_audit_admin_change();
create trigger audit_coupons after insert or update or delete on public.coupons
  for each row execute function public.tg_audit_admin_change();
create trigger audit_products after update or delete on public.products
  for each row execute function public.tg_audit_admin_change();
create trigger audit_tickets after update on public.support_tickets
  for each row execute function public.tg_audit_admin_change();
create trigger audit_cities after insert or update or delete on public.cities
  for each row execute function public.tg_audit_admin_change();
create trigger audit_neighborhoods after insert or update or delete on public.neighborhoods
  for each row execute function public.tg_audit_admin_change();

-- ---------------------------------------------------------------- notifications
create or replace function public._notify(
  p_user uuid, p_type text, p_title text, p_body text,
  p_order uuid default null, p_priority text default 'normal', p_data jsonb default '{}')
returns void language sql security definer set search_path = public as $$
  insert into public.notifications(user_id, type, title, body, order_id, priority, data)
  select p_user, p_type, p_title, coalesce(p_body, ''), p_order, p_priority, coalesce(p_data, '{}')
  where p_user is not null
$$;

create or replace function public._notify_support(p_supervisors_only boolean,
  p_type text, p_title text, p_body text, p_order uuid, p_priority text, p_data jsonb default '{}')
returns int language plpgsql security definer set search_path = public as $$
declare v_count int;
begin
  insert into public.notifications(user_id, type, title, body, order_id, priority, data)
  select distinct u.id, p_type, p_title, p_body, p_order, p_priority, coalesce(p_data, '{}')
  from (
    select se.user_id as id from public.support_employees se
      join public.user_roles r on r.user_id = se.user_id and r.role = 'support'
     where se.is_active and (not p_supervisors_only or se.is_supervisor)
    union
    select user_id from public.user_roles where role = 'super_admin' and p_supervisors_only
  ) u;
  get diagnostics v_count = row_count;
  return v_count;
end $$;

create or replace function public._notify_admins(p_type text, p_title text, p_body text, p_data jsonb default '{}')
returns void language sql security definer set search_path = public as $$
  insert into public.notifications(user_id, type, title, body, data)
  select user_id, p_type, p_title, p_body, coalesce(p_data, '{}') from public.user_roles where role = 'super_admin'
$$;

create or replace function public.mark_notifications_read(p_ids bigint[] default null)
returns int language plpgsql security definer set search_path = public as $$
declare v_uid uuid := public._require_user(); v_n int;
begin
  update public.notifications set is_read = true
   where user_id = v_uid and not is_read and (p_ids is null or id = any(p_ids));
  get diagnostics v_n = row_count;
  return v_n;
end $$;

-- ---------------------------------------------------------------- new auth user → profile
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_phone text := nullif(regexp_replace(coalesce(new.raw_user_meta_data ->> 'phone', new.phone, ''), '[^0-9+]', '', 'g'), '');
begin
  insert into public.profiles(id, full_name, phone, email)
  values (new.id,
          coalesce(nullif(trim(new.raw_user_meta_data ->> 'full_name'), ''), ''),
          v_phone,
          case when new.email like '%@phone.%' then null else new.email end)
  on conflict (id) do nothing;
  insert into public.user_roles(user_id, role) values (new.id, 'customer') on conflict do nothing;
  return new;
end $$;

create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------- column guards
-- Trusted SECURITY DEFINER code sets souq.internal = 'on' (transaction-local)
-- before touching guarded columns on behalf of the system.
create or replace function public._internal()
returns boolean language sql stable as $$
  select coalesce(current_setting('souq.internal', true), '') = 'on'
$$;
-- profiles: users may not change suspension or their login phone
create or replace function public.tg_guard_profile()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if public.is_admin() or auth.uid() is null or public._internal() then return new; end if;
  if new.is_suspended is distinct from old.is_suspended then
    raise exception 'FORBIDDEN_FIELD:is_suspended' using errcode = '42501';
  end if;
  if new.phone is distinct from old.phone and old.phone is not null then
    raise exception 'FORBIDDEN_FIELD:phone' using errcode = '42501';
  end if;
  return new;
end $$;
create trigger profiles_guard before update on public.profiles
  for each row execute function public.tg_guard_profile();

-- shops: merchants cannot self-approve, self-feature, change rating or commission
create or replace function public.tg_guard_shop()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if public.is_admin() or auth.uid() is null or public._internal() then return new; end if;
  if tg_op = 'INSERT' then
    new.status := 'pending'; new.is_featured := false; new.featured_until := null;
    new.rating_avg := 0; new.rating_count := 0; new.commission_rate := null; new.status_reason := null;
    return new;
  end if;
  if new.status is distinct from old.status
     or new.is_featured is distinct from old.is_featured
     or new.featured_until is distinct from old.featured_until
     or new.rating_avg is distinct from old.rating_avg
     or new.rating_count is distinct from old.rating_count
     or new.commission_rate is distinct from old.commission_rate
     or new.status_reason is distinct from old.status_reason
     or new.merchant_id is distinct from old.merchant_id then
    raise exception 'FORBIDDEN_FIELD:shop_admin_fields' using errcode = '42501';
  end if;
  return new;
end $$;
create trigger shops_guard before insert or update on public.shops
  for each row execute function public.tg_guard_shop();

-- products: sponsorship is a paid placement set by admins; enforce plan product limit
create or replace function public.shop_plan(p_shop uuid)
returns public.subscription_plans language sql stable security definer set search_path = public as $$
  select coalesce(
    (select p from public.subscriptions s join public.subscription_plans p on p.id = s.plan_id
      where s.shop_id = p_shop and s.status = 'active' and (s.ends_at is null or s.ends_at > now())
      order by s.ends_at desc nulls first limit 1),
    (select p from public.subscription_plans p where p.code = 'free' limit 1))
$$;

create or replace function public.tg_guard_product()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_plan public.subscription_plans; v_count int;
begin
  if public.is_admin() or auth.uid() is null or public._internal() then return new; end if;
  if tg_op = 'INSERT' then
    new.is_sponsored := false; new.sponsored_until := null;
    v_plan := public.shop_plan(new.shop_id);
    if v_plan.max_products is not null then
      select count(*) into v_count from public.products where shop_id = new.shop_id and not is_deleted;
      if v_count >= v_plan.max_products then
        raise exception 'PLAN_PRODUCT_LIMIT:%', v_plan.max_products using errcode = 'P0001';
      end if;
    end if;
    return new;
  end if;
  if new.is_sponsored is distinct from old.is_sponsored or new.sponsored_until is distinct from old.sponsored_until
     or new.shop_id is distinct from old.shop_id then
    raise exception 'FORBIDDEN_FIELD:product_admin_fields' using errcode = '42501';
  end if;
  return new;
end $$;
create trigger products_guard before insert or update on public.products
  for each row execute function public.tg_guard_product();

-- every product gets an inventory row
create or replace function public.tg_product_inventory()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.inventory(product_id) values (new.id) on conflict do nothing;
  return new;
end $$;
create trigger products_inventory after insert on public.products
  for each row execute function public.tg_product_inventory();

-- reviews: keep shop rating aggregates in sync
create or replace function public.tg_review_rating()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_shop uuid := coalesce(new.shop_id, old.shop_id);
begin
  perform set_config('souq.internal', 'on', true);
  update public.shops s set
    rating_avg   = coalesce((select round(avg(rating)::numeric, 2) from public.reviews where shop_id = v_shop and not is_hidden), 0),
    rating_count = (select count(*) from public.reviews where shop_id = v_shop and not is_hidden)
  where s.id = v_shop;
  perform set_config('souq.internal', 'off', true);
  return coalesce(new, old);
end $$;
create trigger reviews_rating after insert or update or delete on public.reviews
  for each row execute function public.tg_review_rating();

-- ---------------------------------------------------------------- shop opening hours
-- working_hours = {"sat":{"open":"09:00","close":"23:00","closed":false}, ...}
create or replace function public.is_open_now(s public.shops)
returns boolean language plpgsql stable set search_path = public as $$
declare
  v_local timestamp := now() at time zone 'Africa/Cairo';
  v_day text := lower(to_char(v_local, 'dy'));
  v_prev text := lower(to_char(v_local - interval '1 day', 'dy'));
  v_t time := v_local::time;
  d jsonb; p jsonb;
  v_open time; v_close time;
begin
  if not s.is_open or s.status <> 'approved' then return false; end if;
  if s.working_hours is null or s.working_hours = '{}'::jsonb then return true; end if;
  d := s.working_hours -> v_day;
  if d is not null and not coalesce((d ->> 'closed')::boolean, false) then
    v_open := (d ->> 'open')::time; v_close := (d ->> 'close')::time;
    if v_open = v_close then return true; end if;                       -- 24h
    if v_close > v_open and v_t >= v_open and v_t < v_close then return true; end if;
    if v_close < v_open and v_t >= v_open then return true; end if;      -- closes after midnight
  end if;
  p := s.working_hours -> v_prev;                                        -- yesterday's late shift
  if p is not null and not coalesce((p ->> 'closed')::boolean, false) then
    v_open := (p ->> 'open')::time; v_close := (p ->> 'close')::time;
    if v_close < v_open and v_t < v_close then return true; end if;
  end if;
  return false;
end $$;

-- ---------------------------------------------------------------- discovery
create or replace function public.nearby_shops(
  p_lat double precision default null, p_lng double precision default null,
  p_city_id bigint default null, p_neighborhood_id bigint default null,
  p_category_id bigint default null, p_search text default null,
  p_limit int default 50)
returns table (
  id uuid, name text, name_en text, description text, logo_url text, cover_url text,
  category_id bigint, city_id bigint, neighborhood_id bigint, address text, phone text,
  lat double precision, lng double precision, rating_avg numeric, rating_count int,
  offers_delivery boolean, offers_pickup boolean, delivery_fee numeric, min_order numeric,
  is_featured boolean, open_now boolean, distance_km double precision)
language sql stable security definer set search_path = public as $$
  select s.id, s.name, s.name_en, s.description, s.logo_url, s.cover_url,
         s.category_id, s.city_id, s.neighborhood_id, s.address, s.phone,
         s.lat, s.lng, s.rating_avg, s.rating_count,
         s.offers_delivery, s.offers_pickup, s.delivery_fee, s.min_order,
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
$$;
