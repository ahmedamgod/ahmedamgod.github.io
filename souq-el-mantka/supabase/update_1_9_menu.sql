-- SOUQ EL MANTKA – update 1.9: restaurant menus (sections, sizes & add-ons, prep time, emergency phone).
-- Safe to run more than once.

-- =====================================================================
-- Migration 7: restaurant-ready menus
--   * menu sections (مشويات / سندوتشات / مشروبات ...)
--   * product option groups: sizes (choose one) and add-ons (choose many)
--   * preparation time (shop default + per order estimate)
--   * merchant emergency phone (visible to staff only)
-- =====================================================================

-- ---------------------------------------------------------------- menu sections
create table if not exists public.menu_sections (
  id          uuid primary key default gen_random_uuid(),
  shop_id     uuid not null references public.shops(id) on delete cascade,
  name        text not null check (char_length(name) between 1 and 60),
  name_en     text,
  sort_order  int not null default 0,
  created_at  timestamptz not null default now()
);
create index if not exists menu_sections_shop_idx on public.menu_sections(shop_id, sort_order);
alter table public.products add column if not exists section_id uuid references public.menu_sections(id) on delete set null;

-- ---------------------------------------------------------------- options (sizes / add-ons)
create table if not exists public.product_option_groups (
  id          uuid primary key default gen_random_uuid(),
  product_id  uuid not null references public.products(id) on delete cascade,
  name        text not null check (char_length(name) between 1 and 60),   -- e.g. الحجم / إضافات
  name_en     text,
  type        text not null default 'single' check (type in ('single', 'multi')),
  required    boolean not null default false,
  max_select  int check (max_select is null or max_select >= 1),
  sort_order  int not null default 0,
  created_at  timestamptz not null default now()
);
create index if not exists option_groups_product_idx on public.product_option_groups(product_id, sort_order);

create table if not exists public.product_options (
  id           uuid primary key default gen_random_uuid(),
  group_id     uuid not null references public.product_option_groups(id) on delete cascade,
  name         text not null check (char_length(name) between 1 and 60),  -- e.g. كبير / جبنة إضافية
  name_en      text,
  price_delta  numeric(10,2) not null default 0 check (price_delta >= 0),
  is_available boolean not null default true,
  sort_order   int not null default 0
);
create index if not exists options_group_idx on public.product_options(group_id, sort_order);

alter table public.order_items add column if not exists options jsonb not null default '[]'::jsonb;
alter table public.order_items add column if not exists options_text text;

-- ---------------------------------------------------------------- prep time & emergency phone
alter table public.shops add column if not exists prep_minutes int check (prep_minutes is null or prep_minutes between 5 and 240);
alter table public.orders add column if not exists prep_minutes int check (prep_minutes is null or prep_minutes between 5 and 240);
alter table public.orders add column if not exists estimated_ready_at timestamptz;
alter table public.merchants add column if not exists backup_phone text check (backup_phone is null or backup_phone ~ '^\+?[0-9]{8,15}$');

-- ---------------------------------------------------------------- order placement (now with options)
create or replace function public.place_order(
  p_shop_id uuid,
  p_items jsonb,                       -- [{"product_id": "...", "quantity": 2, "options": ["<option id>", ...]}, ...]
  p_fulfillment public.fulfillment_type,
  p_client_request_id uuid,
  p_delivery_address text default null,
  p_delivery_lat double precision default null,
  p_delivery_lng double precision default null,
  p_neighborhood_id bigint default null,
  p_notes text default null,
  p_coupon_code text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := public._require_user();
  v_profile public.profiles;
  v_shop public.shops;
  v_existing public.orders;
  v_order_id uuid;
  v_order_number bigint;
  v_subtotal numeric(10,2) := 0;
  v_discount numeric(10,2) := 0;
  v_fee numeric(10,2) := 0;
  v_coupon public.coupons;
  v_rate numeric(5,4) := 0;
  v_open_count int;
  v_max_open int := public.setting_num('orders', 'max_open_per_customer', 5)::int;
  r record; g record;
  v_cnt int; v_bad int;
begin
  if p_client_request_id is null then raise exception 'CLIENT_REQUEST_ID_REQUIRED'; end if;

  select * into v_existing from public.orders where customer_id = v_uid and client_request_id = p_client_request_id;
  if found then
    return jsonb_build_object('id', v_existing.id, 'order_number', v_existing.order_number, 'duplicate', true);
  end if;

  select * into v_profile from public.profiles where id = v_uid;
  if coalesce(v_profile.phone, '') = '' then raise exception 'PROFILE_PHONE_REQUIRED'; end if;
  if coalesce(trim(v_profile.full_name), '') = '' then raise exception 'PROFILE_NAME_REQUIRED'; end if;

  select count(*) into v_open_count from public.orders where customer_id = v_uid and status in ('PENDING','ESCALATED');
  if v_open_count >= v_max_open then raise exception 'TOO_MANY_OPEN_ORDERS'; end if;

  select * into v_shop from public.shops where id = p_shop_id for share;
  if not found or v_shop.status <> 'approved'
     or not exists (select 1 from public.merchants where id = v_shop.merchant_id and status = 'approved') then
    raise exception 'SHOP_UNAVAILABLE';
  end if;
  if public.owns_shop(p_shop_id, v_uid) then raise exception 'CANNOT_ORDER_FROM_OWN_SHOP'; end if;
  if not public.is_open_now(v_shop) then raise exception 'SHOP_CLOSED'; end if;
  if p_fulfillment = 'delivery' and not v_shop.offers_delivery then raise exception 'DELIVERY_NOT_OFFERED'; end if;
  if p_fulfillment = 'pickup' and not v_shop.offers_pickup then raise exception 'PICKUP_NOT_OFFERED'; end if;
  if p_fulfillment = 'delivery' and coalesce(trim(p_delivery_address), '') = '' then raise exception 'DELIVERY_ADDRESS_REQUIRED'; end if;

  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then raise exception 'CART_EMPTY'; end if;
  if jsonb_array_length(p_items) > 50 then raise exception 'CART_TOO_LARGE'; end if;

  -- one line per (product, chosen options) combination
  create temporary table if not exists _cart2 (
    line_key text primary key, product_id uuid, quantity int, option_ids uuid[],
    name text, unit_price numeric(10,2), options jsonb, options_text text) on commit drop;
  truncate _cart2;
  insert into _cart2(line_key, product_id, quantity, option_ids)
  select x.pid::text || ':' || coalesce(array_to_string(x.opts, ','), ''), x.pid, sum(x.qty), x.opts
    from (select (e ->> 'product_id')::uuid as pid, (e ->> 'quantity')::int as qty,
                 (select coalesce(array_agg(distinct o::uuid order by o::uuid), '{}')
                    from jsonb_array_elements_text(coalesce(e -> 'options', '[]'::jsonb)) o) as opts
            from jsonb_array_elements(p_items) e) x
   group by x.pid, x.opts;
  if exists (select 1 from _cart2 where quantity is null or quantity < 1 or quantity > 999) then
    raise exception 'INVALID_QUANTITY';
  end if;

  perform 1 from public.products where id in (select product_id from _cart2) order by id for update;
  perform 1 from public.inventory where product_id in (select product_id from _cart2) order by product_id for update;

  for r in
    select c.line_key, c.product_id, c.option_ids, p.name, p.price, p.is_available, p.is_deleted, p.shop_id
      from _cart2 c left join public.products p on p.id = c.product_id order by c.line_key
  loop
    if r.shop_id is null or r.shop_id <> p_shop_id or r.is_deleted then raise exception 'PRODUCT_NOT_IN_SHOP:%', r.product_id; end if;
    if not r.is_available then raise exception 'PRODUCT_UNAVAILABLE:%', r.name; end if;

    -- every chosen option must belong to this product and be available
    select count(*) into v_bad from unnest(r.option_ids) oid
     where not exists (select 1 from public.product_options o join public.product_option_groups g2 on g2.id = o.group_id
                        where o.id = oid and g2.product_id = r.product_id and o.is_available);
    if v_bad > 0 then raise exception 'OPTION_INVALID:%', r.name; end if;
    -- group rules: required / single / max
    for g in select * from public.product_option_groups where product_id = r.product_id loop
      select count(*) into v_cnt from public.product_options o where o.group_id = g.id and o.id = any(r.option_ids);
      if g.required and v_cnt = 0 then raise exception 'OPTION_REQUIRED:% – %', r.name, g.name; end if;
      if g.type = 'single' and v_cnt > 1 then raise exception 'OPTION_SINGLE:% – %', r.name, g.name; end if;
      if g.max_select is not null and v_cnt > g.max_select then raise exception 'OPTION_MAX:% – %', r.name, g.name; end if;
    end loop;

    update _cart2 c set
      name = r.name,
      unit_price = r.price + coalesce((select sum(o.price_delta) from public.product_options o where o.id = any(r.option_ids)), 0),
      options = coalesce((select jsonb_agg(jsonb_build_object('id', o.id, 'group', g2.name, 'name', o.name, 'price', o.price_delta) order by g2.sort_order, o.sort_order)
                            from public.product_options o join public.product_option_groups g2 on g2.id = o.group_id
                           where o.id = any(r.option_ids)), '[]'::jsonb),
      options_text = (select string_agg(o.name, '، ' order by g2.sort_order, o.sort_order)
                        from public.product_options o join public.product_option_groups g2 on g2.id = o.group_id where o.id = any(r.option_ids))
     where c.line_key = r.line_key;
  end loop;

  -- stock is per product (all option combinations together)
  for r in select c.product_id, sum(c.quantity) qty, max(c.name) name, i.quantity stock
             from _cart2 c join public.inventory i on i.product_id = c.product_id group by c.product_id, i.quantity loop
    if r.stock is not null and r.stock < r.qty then raise exception 'INSUFFICIENT_STOCK:%:%', r.name, r.stock; end if;
  end loop;

  select coalesce(sum(unit_price * quantity), 0) into v_subtotal from _cart2;
  if v_subtotal < v_shop.min_order then raise exception 'BELOW_MIN_ORDER:%', v_shop.min_order; end if;
  if p_fulfillment = 'delivery' then v_fee := v_shop.delivery_fee; end if;

  if coalesce(trim(p_coupon_code), '') <> '' then
    select * into v_coupon from public.coupons
     where code = upper(trim(p_coupon_code)) and is_active and (shop_id = p_shop_id or shop_id is null)
       and starts_at <= now() and (ends_at is null or ends_at > now())
     order by shop_id nulls last limit 1 for update;
    if not found then raise exception 'COUPON_INVALID'; end if;
    if v_coupon.usage_limit is not null and v_coupon.used_count >= v_coupon.usage_limit then raise exception 'COUPON_EXHAUSTED'; end if;
    if v_subtotal < v_coupon.min_order then raise exception 'COUPON_MIN_ORDER:%', v_coupon.min_order; end if;
    if (select count(*) from public.orders where customer_id = v_uid and coupon_id = v_coupon.id
          and status not in ('CANCELLED','REJECTED')) >= v_coupon.per_customer_limit then
      raise exception 'COUPON_ALREADY_USED';
    end if;
    v_discount := case v_coupon.discount_type when 'percent' then round(v_subtotal * v_coupon.value / 100, 2) else v_coupon.value end;
    if v_coupon.max_discount is not null then v_discount := least(v_discount, v_coupon.max_discount); end if;
    v_discount := least(v_discount, v_subtotal);
    update public.coupons set used_count = used_count + 1 where id = v_coupon.id;
  end if;

  if coalesce((public.setting('commission') ->> 'enabled')::boolean, false) then
    v_rate := coalesce(v_shop.commission_rate, public.setting_num('commission', 'default_rate', 0));
  end if;

  insert into public.orders(client_request_id, customer_id, shop_id, fulfillment,
      subtotal, discount, delivery_fee, total, coupon_id, commission_rate,
      customer_name, customer_phone, delivery_address, delivery_lat, delivery_lng, neighborhood_id, notes,
      merchant_notified_at, prep_minutes)
  values (p_client_request_id, v_uid, p_shop_id, p_fulfillment,
      v_subtotal, v_discount, v_fee, v_subtotal - v_discount + v_fee, v_coupon.id, v_rate,
      v_profile.full_name, v_profile.phone,
      case when p_fulfillment = 'delivery' then trim(p_delivery_address) end,
      p_delivery_lat, p_delivery_lng, coalesce(p_neighborhood_id, v_profile.neighborhood_id),
      nullif(trim(p_notes), ''), now(), v_shop.prep_minutes)
  on conflict (customer_id, client_request_id) do nothing
  returning id, order_number into v_order_id, v_order_number;

  if v_order_id is null then
    select * into v_existing from public.orders where customer_id = v_uid and client_request_id = p_client_request_id;
    return jsonb_build_object('id', v_existing.id, 'order_number', v_existing.order_number, 'duplicate', true);
  end if;

  insert into public.order_items(order_id, product_id, product_name, unit_price, quantity, line_total, options, options_text)
  select v_order_id, product_id, name, unit_price, quantity, unit_price * quantity, options, options_text from _cart2 order by line_key;

  update public.inventory i set quantity = i.quantity - c.qty
    from (select product_id, sum(quantity) qty from _cart2 group by product_id) c
   where i.product_id = c.product_id and i.quantity is not null;

  insert into public.order_status_history(order_id, from_status, to_status, actor_id, actor_role, note)
  values (v_order_id, null, 'PENDING', v_uid, 'customer', null);
  perform public._order_activity(v_order_id, 'order_created', 'customer',
    jsonb_build_object('total', v_subtotal - v_discount + v_fee, 'items', (select count(*) from _cart2)));

  perform public._notify(public.shop_owner(p_shop_id), 'new_order', 'طلب جديد #' || v_order_number,
    'إجمالي ' || (v_subtotal - v_discount + v_fee) || ' ج.م — من فضلك اقبل أو ارفض الطلب',
    v_order_id, 'critical', jsonb_build_object('title_en', 'New order #' || v_order_number));
  perform public._order_activity(v_order_id, 'merchant_notified', 'system', '{}');
  perform public._notify(v_uid, 'order_placed', 'تم إرسال طلبك #' || v_order_number,
    'الطلب وصل للمحل وفي انتظار تأكيده', v_order_id, 'normal',
    jsonb_build_object('title_en', 'Order #' || v_order_number || ' sent'));

  return jsonb_build_object('id', v_order_id, 'order_number', v_order_number, 'duplicate', false);
end $$;

-- ---------------------------------------------------------------- accept with a preparation estimate
drop function if exists public.merchant_respond_order(uuid, boolean, text);
create or replace function public.merchant_respond_order(p_order uuid, p_accept boolean, p_reason text default null, p_prep_minutes int default null)
returns public.orders language plpgsql security definer set search_path = public as $$
declare v_uid uuid := public._require_user(); o public.orders; v_prep int;
begin
  select * into o from public.orders where id = p_order;
  if not found or not public.owns_shop(o.shop_id, v_uid) then raise exception 'ORDER_NOT_FOUND' using errcode = 'P0002'; end if;
  if not p_accept and coalesce(trim(p_reason), '') = '' then raise exception 'REJECT_REASON_REQUIRED'; end if;
  if p_prep_minutes is not null and p_prep_minutes not between 5 and 240 then raise exception 'INVALID_PREP_TIME'; end if;
  o := public._change_order_status(p_order, case when p_accept then 'ACCEPTED' else 'REJECTED' end::public.order_status,
                                   'merchant', nullif(trim(p_reason), ''));
  if p_accept then
    v_prep := coalesce(p_prep_minutes, o.prep_minutes);
    if v_prep is not null then
      update public.orders set prep_minutes = v_prep, estimated_ready_at = now() + make_interval(mins => v_prep)
       where id = p_order returning * into o;
      perform public._notify(o.customer_id, 'order_eta', 'طلبك #' || o.order_number || ' هيجهز خلال حوالي ' || v_prep || ' دقيقة',
        '', p_order, 'normal', jsonb_build_object('title_en', 'Order #' || o.order_number || ' ready in ~' || v_prep || ' min'));
    end if;
  end if;
  perform public._order_activity(p_order, case when p_accept then 'merchant_accepted' else 'merchant_rejected' end, 'merchant',
    jsonb_build_object('response_seconds', round(extract(epoch from (o.responded_at - o.created_at))), 'prep_minutes', v_prep));
  return o;
end $$;

create or replace function public.merchant_update_order_status(p_order uuid, p_status public.order_status, p_note text default null)
returns public.orders language plpgsql security definer set search_path = public as $$
declare v_uid uuid := public._require_user(); o public.orders;
begin
  select * into o from public.orders where id = p_order;
  if not found or not public.owns_shop(o.shop_id, v_uid) then raise exception 'ORDER_NOT_FOUND' using errcode = 'P0002'; end if;
  if p_status in ('ACCEPTED','REJECTED') then
    return public.merchant_respond_order(p_order, p_status = 'ACCEPTED', p_note, null);
  end if;
  if p_status = 'CANCELLED' and coalesce(trim(p_note), '') = '' then raise exception 'CANCEL_REASON_REQUIRED'; end if;
  return public._change_order_status(p_order, p_status, 'merchant', nullif(trim(p_note), ''));
end $$;

-- staff see the emergency number in the control center
create or replace function public.control_center_order(p_order uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v jsonb;
begin
  perform public._require_support();
  select jsonb_build_object(
    'order', to_jsonb(o),
    'shop', jsonb_build_object('id', s.id, 'name', s.name, 'phone', s.phone, 'whatsapp', s.whatsapp, 'address', s.address,
                               'owner_name', m.owner_name, 'owner_phone', m.phone, 'backup_phone', m.backup_phone,
                               'is_open', s.is_open, 'open_now', public.is_open_now(s)),
    'items', (select coalesce(jsonb_agg(to_jsonb(i) order by i.id), '[]') from public.order_items i where i.order_id = o.id),
    'history', (select coalesce(jsonb_agg(to_jsonb(h) || jsonb_build_object('actor_name', p.full_name) order by h.created_at), '[]')
                  from public.order_status_history h left join public.profiles p on p.id = h.actor_id where h.order_id = o.id),
    'activity', (select coalesce(jsonb_agg(to_jsonb(a) || jsonb_build_object('actor_name', p.full_name) order by a.created_at), '[]')
                  from public.order_activity a left join public.profiles p on p.id = a.actor_id where a.order_id = o.id),
    'calls', (select coalesce(jsonb_agg(to_jsonb(c) || jsonb_build_object('employee_name', p.full_name) order by c.attempted_at), '[]')
                  from public.call_attempts c join public.profiles p on p.id = c.employee_id where c.order_id = o.id),
    'notes', (select coalesce(jsonb_agg(to_jsonb(n) || jsonb_build_object('employee_name', p.full_name) order by n.created_at), '[]')
                  from public.follow_up_notes n join public.profiles p on p.id = n.employee_id where n.order_id = o.id),
    'escalation', (select to_jsonb(e) || jsonb_build_object('assigned_name', p.full_name)
                     from public.order_escalations e left join public.profiles p on p.id = e.assigned_to where e.order_id = o.id),
    'assignments', (select coalesce(jsonb_agg(to_jsonb(a) || jsonb_build_object('employee_name', p.full_name) order by a.assigned_at), '[]')
                  from public.employee_assignments a join public.profiles p on p.id = a.employee_id where a.order_id = o.id),
    'server_now', now())
  into v
  from public.orders o join public.shops s on s.id = o.shop_id join public.merchants m on m.id = s.merchant_id
  where o.id = p_order;
  if v is null then raise exception 'ORDER_NOT_FOUND' using errcode = 'P0002'; end if;
  return v;
end $$;

-- the control-center queue summary shows the chosen options too
create or replace function public.control_center_queue(p_scope text default 'active')
returns table (
  order_id uuid, order_number bigint, status public.order_status, fulfillment public.fulfillment_type,
  total numeric, created_at timestamptz, escalated_at timestamptz, reminder_sent_at timestamptz,
  supervisor_notified_at timestamptz, waiting_seconds int,
  escalation_id uuid, escalation_status public.escalation_status, escalation_level text,
  assigned_to uuid, assigned_name text, lock_expires_at timestamptz, resolved_at timestamptz, resolution text,
  shop_id uuid, shop_name text, shop_phone text, merchant_name text, merchant_phone text,
  customer_name text, customer_phone text, items_summary text,
  call_count int, last_call_outcome public.call_outcome, last_call_at timestamptz)
language plpgsql stable security definer set search_path = public as $$
begin
  perform public._require_support();
  return query
  select o.id, o.order_number, o.status, o.fulfillment, o.total, o.created_at, o.escalated_at, o.reminder_sent_at,
         o.supervisor_notified_at,
         extract(epoch from (coalesce(o.responded_at, o.cancelled_at, now()) - o.created_at))::int,
         e.id, e.status, e.level, e.assigned_to, ap.full_name, e.lock_expires_at, e.resolved_at, e.resolution,
         s.id, s.name, s.phone, m.owner_name, m.phone,
         o.customer_name, o.customer_phone,
         (select string_agg(oi.quantity || '× ' || oi.product_name || coalesce(' (' || oi.options_text || ')', ''), '، ' order by oi.id)
            from public.order_items oi where oi.order_id = o.id),
         (select count(*)::int from public.call_attempts c where c.order_id = o.id),
         (select c.outcome from public.call_attempts c where c.order_id = o.id order by c.attempted_at desc limit 1),
         (select max(c.attempted_at) from public.call_attempts c where c.order_id = o.id)
    from public.orders o
    join public.shops s on s.id = o.shop_id
    join public.merchants m on m.id = s.merchant_id
    left join public.order_escalations e on e.order_id = o.id
    left join public.profiles ap on ap.id = e.assigned_to
   where case p_scope
           when 'active'   then o.status in ('PENDING', 'ESCALATED')
           when 'mine'     then e.assigned_to = auth.uid() and e.status <> 'resolved'
           when 'resolved' then e.status = 'resolved' and e.resolved_at > now() - interval '24 hours'
           else false end
   order by (o.status = 'ESCALATED') desc, o.created_at asc
   limit 300;
end $$;

-- ---------------------------------------------------------------- RLS
alter table public.menu_sections enable row level security;
alter table public.product_option_groups enable row level security;
alter table public.product_options enable row level security;

drop policy if exists menu_sections_read on public.menu_sections;
create policy menu_sections_read on public.menu_sections for select
  using (exists (select 1 from public.shops s where s.id = shop_id and s.status = 'approved') or public.owns_shop(shop_id) or public.is_admin());
drop policy if exists menu_sections_write on public.menu_sections;
create policy menu_sections_write on public.menu_sections for all
  using (public.owns_shop(shop_id) or public.is_admin()) with check (public.owns_shop(shop_id) or public.is_admin());

drop policy if exists option_groups_read on public.product_option_groups;
create policy option_groups_read on public.product_option_groups for select using (true);
drop policy if exists option_groups_write on public.product_option_groups;
create policy option_groups_write on public.product_option_groups for all
  using (exists (select 1 from public.products p where p.id = product_id and (public.owns_shop(p.shop_id) or public.is_admin())))
  with check (exists (select 1 from public.products p where p.id = product_id and (public.owns_shop(p.shop_id) or public.is_admin())));

drop policy if exists options_read on public.product_options;
create policy options_read on public.product_options for select using (true);
drop policy if exists options_write on public.product_options;
create policy options_write on public.product_options for all
  using (exists (select 1 from public.product_option_groups g join public.products p on p.id = g.product_id
                  where g.id = group_id and (public.owns_shop(p.shop_id) or public.is_admin())))
  with check (exists (select 1 from public.product_option_groups g join public.products p on p.id = g.product_id
                  where g.id = group_id and (public.owns_shop(p.shop_id) or public.is_admin())));

-- a product's section must belong to the same shop
create or replace function public.tg_product_section_check()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.section_id is not null and not exists (select 1 from public.menu_sections where id = new.section_id and shop_id = new.shop_id) then
    raise exception 'SECTION_NOT_IN_SHOP';
  end if;
  return new;
end $$;
drop trigger if exists products_section_check on public.products;
create trigger products_section_check before insert or update of section_id on public.products
  for each row execute function public.tg_product_section_check();

-- ---------------------------------------------------------------- privileges
grant select, insert, update, delete on public.menu_sections, public.product_option_groups, public.product_options to anon, authenticated;
grant all on public.menu_sections, public.product_option_groups, public.product_options to service_role;
revoke execute on function public.merchant_respond_order(uuid, boolean, text, int) from public, anon;
grant execute on function public.merchant_respond_order(uuid, boolean, text, int) to authenticated, service_role;
revoke execute on function public.tg_product_section_check() from public, anon, authenticated;
