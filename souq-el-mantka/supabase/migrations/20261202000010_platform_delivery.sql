-- =====================================================================
-- Migration 10: platform delivery (Souq El Mantka couriers)
--   * shops choose: self delivery or platform couriers (set by admin)
--   * couriers: availability, assignment by dispatch, pickup (pays the shop
--     in cash), delivery (collects from the customer), refusals
--   * customers who refuse twice must prepay (support confirms the transfer)
--   * courier earnings per order + cash ledger and settlements
-- Idempotent: safe to run more than once.
-- =====================================================================

-- ---------------------------------------------------------------- columns
alter table public.shops add column if not exists delivery_mode text not null default 'self';
do $$ begin
  alter table public.shops add constraint shops_delivery_mode_chk check (delivery_mode in ('self', 'platform'));
exception when duplicate_object then null; end $$;

alter table public.profiles add column if not exists refusal_count int not null default 0;
alter table public.profiles add column if not exists requires_prepayment boolean not null default false;

alter table public.orders add column if not exists placed_at timestamptz;
alter table public.orders add column if not exists delivery_mode text not null default 'self';
alter table public.orders add column if not exists payment_status text not null default 'cash_on_delivery';
alter table public.orders add column if not exists prepay_reference text;
alter table public.orders add column if not exists prepaid_at timestamptz;
alter table public.orders add column if not exists prepaid_confirmed_by uuid references public.profiles(id);
alter table public.orders add column if not exists courier_id uuid references public.profiles(id);
alter table public.orders add column if not exists courier_assigned_at timestamptz;
alter table public.orders add column if not exists picked_up_at timestamptz;
alter table public.orders add column if not exists delivered_at timestamptz;
alter table public.orders add column if not exists courier_fee numeric(10,2);
alter table public.orders add column if not exists courier_paid_shop numeric(10,2);
alter table public.orders add column if not exists courier_collected numeric(10,2);
alter table public.orders add column if not exists refused boolean not null default false;
-- couriers appear in the order history
do $$
declare c text;
begin
  select conname into c from pg_constraint where conrelid = 'public.order_status_history'::regclass and contype = 'c' and pg_get_constraintdef(oid) like '%actor_role%';
  if c is not null then execute format('alter table public.order_status_history drop constraint %I', c); end if;
  alter table public.order_status_history add constraint order_status_history_actor_role_check
    check (actor_role in ('customer','merchant','support','admin','system','courier'));
end $$;
create index if not exists orders_courier_idx on public.orders(courier_id, created_at desc) where courier_id is not null;
create index if not exists orders_dispatch_idx on public.orders(created_at) where delivery_mode = 'platform' and courier_id is null;

create table if not exists public.couriers (
  user_id       uuid primary key references public.profiles(id) on delete cascade,
  phone         text not null,
  vehicle       text not null default 'motorcycle' check (vehicle in ('motorcycle', 'bicycle', 'car', 'walk')),
  is_active     boolean not null default true,
  is_available  boolean not null default false,
  cash_limit    numeric(10,2) not null default 1000,
  notes         text,
  created_by    uuid references public.profiles(id),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
drop trigger if exists couriers_updated on public.couriers;
create trigger couriers_updated before update on public.couriers for each row execute function public.tg_set_updated_at();

create table if not exists public.courier_settlements (
  id          bigint generated always as identity primary key,
  courier_id  uuid not null references public.profiles(id),
  amount      numeric(10,2) not null,     -- cash handed by the courier to the platform (+) or paid to him (-)
  note        text,
  recorded_by uuid references public.profiles(id),
  created_at  timestamptz not null default now()
);
create index if not exists courier_settlements_idx on public.courier_settlements(courier_id, created_at desc);

insert into public.app_settings(key, value, description) values
  ('delivery', '{"platform_fee":15,"courier_pay":10,"refusal_limit":2,"prepay_instapay":"","prepay_wallet":""}',
   'Platform delivery: fee charged to the customer, courier pay per order, refusals before prepayment is required, transfer details')
on conflict (key) do nothing;

-- ---------------------------------------------------------------- helpers
create or replace function public.is_courier(p_user uuid default auth.uid())
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.couriers c join public.user_roles r on r.user_id = c.user_id and r.role = 'courier'
                  where c.user_id = p_user and c.is_active)
$$;

create or replace function public.can_view_order(p_order uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.orders o
     where o.id = p_order
       and (o.customer_id = auth.uid() or public.owns_shop(o.shop_id) or public.is_support() or o.courier_id = auth.uid()))
$$;

-- customers cannot clear their own refusal record
create or replace function public.tg_guard_profile()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if public.is_admin() or auth.uid() is null or public._internal() then return new; end if;
  if new.is_suspended is distinct from old.is_suspended then raise exception 'FORBIDDEN_FIELD:is_suspended' using errcode = '42501'; end if;
  if new.phone is distinct from old.phone and old.phone is not null then raise exception 'FORBIDDEN_FIELD:phone' using errcode = '42501'; end if;
  if new.refusal_count is distinct from old.refusal_count or new.requires_prepayment is distinct from old.requires_prepayment then
    raise exception 'FORBIDDEN_FIELD:prepayment' using errcode = '42501';
  end if;
  return new;
end $$;

-- delivery mode is a platform decision
create or replace function public.tg_guard_shop()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if public.is_admin() or auth.uid() is null or public._internal() then return new; end if;
  if tg_op = 'INSERT' then
    new.status := 'pending'; new.is_featured := false; new.featured_until := null;
    new.rating_avg := 0; new.rating_count := 0; new.commission_rate := null; new.status_reason := null; new.delivery_mode := 'self';
    return new;
  end if;
  if new.status is distinct from old.status or new.is_featured is distinct from old.is_featured
     or new.featured_until is distinct from old.featured_until or new.rating_avg is distinct from old.rating_avg
     or new.rating_count is distinct from old.rating_count or new.commission_rate is distinct from old.commission_rate
     or new.status_reason is distinct from old.status_reason or new.merchant_id is distinct from old.merchant_id
     or new.delivery_mode is distinct from old.delivery_mode then
    raise exception 'FORBIDDEN_FIELD:shop_admin_fields' using errcode = '42501';
  end if;
  return new;
end $$;

-- ---------------------------------------------------------------- state machine (+ courier, + prepayment)
create or replace function public.order_transition_allowed(
  p_from public.order_status, p_to public.order_status, p_role text, p_fulfillment public.fulfillment_type)
returns boolean language sql immutable as $$
  select case p_role
    when 'merchant' then
      (p_from in ('PENDING','ESCALATED') and p_to in ('ACCEPTED','REJECTED'))
      or (p_from = 'ACCEPTED'  and p_to in ('PREPARING','CANCELLED'))
      or (p_from = 'PREPARING' and p_to in ('READY','CANCELLED'))
      or (p_from = 'READY' and p_to = 'OUT_FOR_DELIVERY' and p_fulfillment = 'delivery')
      or (p_from = 'READY' and p_to = 'COMPLETED')
      or (p_from = 'OUT_FOR_DELIVERY' and p_to = 'COMPLETED')
    when 'customer' then p_from in ('AWAITING_PAYMENT','PENDING','ESCALATED') and p_to = 'CANCELLED'
    when 'support'  then (p_from in ('AWAITING_PAYMENT','PENDING','ESCALATED') and p_to = 'CANCELLED') or (p_from = 'AWAITING_PAYMENT' and p_to = 'PENDING')
    when 'admin'    then (p_from not in ('COMPLETED','CANCELLED','REJECTED') and p_to = 'CANCELLED') or (p_from = 'AWAITING_PAYMENT' and p_to = 'PENDING')
    when 'system'   then p_from = 'PENDING' and p_to = 'ESCALATED'
    when 'courier'  then (p_from in ('ACCEPTED','PREPARING','READY') and p_to = 'OUT_FOR_DELIVERY')
                      or (p_from = 'OUT_FOR_DELIVERY' and p_to in ('COMPLETED','CANCELLED'))
    else false
  end
$$;

create or replace function public._status_label_ar(p public.order_status)
returns text language sql immutable as $$
  select case p
    when 'AWAITING_PAYMENT' then 'في انتظار الدفع المسبق'
    when 'PENDING' then 'في انتظار رد المحل'
    when 'ESCALATED' then 'فريق المتابعة بيتواصل مع المحل'
    when 'ACCEPTED' then 'المحل قبل طلبك'
    when 'REJECTED' then 'المحل اعتذر عن الطلب'
    when 'PREPARING' then 'طلبك بيتجهز'
    when 'READY' then 'طلبك جاهز'
    when 'OUT_FOR_DELIVERY' then 'طلبك في الطريق'
    when 'COMPLETED' then 'تم تسليم الطلب'
    when 'CANCELLED' then 'تم إلغاء الطلب'
  end
$$;

create or replace function public.customer_cancel_order(p_order uuid, p_reason text default null)
returns public.orders language plpgsql security definer set search_path = public as $$
declare v_uid uuid := public._require_user(); o public.orders;
begin
  select * into o from public.orders where id = p_order;
  if not found or o.customer_id <> v_uid then raise exception 'ORDER_NOT_FOUND' using errcode = 'P0002'; end if;
  if o.status not in ('AWAITING_PAYMENT','PENDING','ESCALATED') then raise exception 'ORDER_ALREADY_CONFIRMED_CANNOT_CANCEL'; end if;
  return public._change_order_status(p_order, 'CANCELLED', 'customer', coalesce(nullif(trim(p_reason), ''), 'ألغاه العميل'));
end $$;

-- platform-delivery orders are carried by couriers, not marked delivered by the shop
create or replace function public.merchant_update_order_status(p_order uuid, p_status public.order_status, p_note text default null)
returns public.orders language plpgsql security definer set search_path = public as $$
declare v_uid uuid := public._require_user(); o public.orders;
begin
  select * into o from public.orders where id = p_order;
  if not found or not public.owns_shop(o.shop_id, v_uid) then raise exception 'ORDER_NOT_FOUND' using errcode = 'P0002'; end if;
  if p_status in ('ACCEPTED','REJECTED') then return public.merchant_respond_order(p_order, p_status = 'ACCEPTED', p_note, null); end if;
  if o.delivery_mode = 'platform' and o.fulfillment = 'delivery' and p_status in ('OUT_FOR_DELIVERY','COMPLETED') then
    raise exception 'PLATFORM_COURIER_HANDLES_DELIVERY';
  end if;
  if p_status = 'CANCELLED' and coalesce(trim(p_note), '') = '' then raise exception 'CANCEL_REASON_REQUIRED'; end if;
  return public._change_order_status(p_order, p_status, 'merchant', nullif(trim(p_note), ''));
end $$;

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
  v_platform boolean := false;
  v_prepay boolean := false;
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

  select count(*) into v_open_count from public.orders where customer_id = v_uid and status in ('AWAITING_PAYMENT','PENDING','ESCALATED');
  v_prepay := coalesce(v_profile.requires_prepayment, false);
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
  v_platform := p_fulfillment = 'delivery' and v_shop.delivery_mode = 'platform';
  if p_fulfillment = 'delivery' then
    v_fee := case when v_platform then public.setting_num('delivery', 'platform_fee', v_shop.delivery_fee) else v_shop.delivery_fee end;
  end if;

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
      merchant_notified_at, prep_minutes, delivery_mode, payment_status, status, placed_at)
  values (p_client_request_id, v_uid, p_shop_id, p_fulfillment,
      v_subtotal, v_discount, v_fee, v_subtotal - v_discount + v_fee, v_coupon.id, v_rate,
      v_profile.full_name, v_profile.phone,
      case when p_fulfillment = 'delivery' then trim(p_delivery_address) end,
      p_delivery_lat, p_delivery_lng, coalesce(p_neighborhood_id, v_profile.neighborhood_id),
      nullif(trim(p_notes), ''), case when v_prepay then null else now() end, v_shop.prep_minutes,
      case when v_platform then 'platform' else 'self' end,
      case when v_prepay then 'awaiting_prepayment' else 'cash_on_delivery' end,
      case when v_prepay then 'AWAITING_PAYMENT' else 'PENDING' end::public.order_status, now())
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
  values (v_order_id, null, case when v_prepay then 'AWAITING_PAYMENT' else 'PENDING' end::public.order_status, v_uid, 'customer',
          case when v_prepay then 'دفع مسبق مطلوب' end);
  perform public._order_activity(v_order_id, 'order_created', 'customer',
    jsonb_build_object('total', v_subtotal - v_discount + v_fee, 'items', (select count(*) from _cart2)));

  if v_prepay then
    -- the shop only hears about it after support confirms the transfer
    perform public._notify(v_uid, 'order_prepay', 'طلبك #' || v_order_number || ' مستني الدفع المسبق',
      'حوّل ' || (v_subtotal - v_discount + v_fee) || ' ج.م واكتب رقم التحويل في صفحة الطلب', v_order_id, 'high',
      jsonb_build_object('title_en', 'Order #' || v_order_number || ' awaiting prepayment'));
    perform public._notify_support(false, 'prepay_waiting', 'طلب #' || v_order_number || ' مستني تأكيد دفع مسبق',
      v_profile.full_name || ' — ' || (v_subtotal - v_discount + v_fee) || ' ج.م', v_order_id, 'high', jsonb_build_object('title_en', 'Prepayment to confirm'));
    perform public._order_activity(v_order_id, 'awaiting_prepayment', 'system', '{}');
  else
    perform public._notify(public.shop_owner(p_shop_id), 'new_order', 'طلب جديد #' || v_order_number,
      'إجمالي ' || (v_subtotal - v_discount + v_fee) || ' ج.م — من فضلك اقبل أو ارفض الطلب',
      v_order_id, 'critical', jsonb_build_object('title_en', 'New order #' || v_order_number));
    perform public._order_activity(v_order_id, 'merchant_notified', 'system', '{}');
    perform public._notify(v_uid, 'order_placed', 'تم إرسال طلبك #' || v_order_number,
      'الطلب وصل للمحل وفي انتظار تأكيده', v_order_id, 'normal',
      jsonb_build_object('title_en', 'Order #' || v_order_number || ' sent'));
  end if;

  return jsonb_build_object('id', v_order_id, 'order_number', v_order_number, 'duplicate', false);
end $$;

-- ---------------------------------------------------------------- prepayment
create or replace function public.customer_prepay_reference(p_order uuid, p_reference text)
returns void language plpgsql security definer set search_path = public as $$
declare v_uid uuid := public._require_user(); o public.orders;
begin
  select * into o from public.orders where id = p_order;
  if not found or o.customer_id <> v_uid then raise exception 'ORDER_NOT_FOUND' using errcode = 'P0002'; end if;
  if o.status <> 'AWAITING_PAYMENT' then raise exception 'ORDER_NOT_AWAITING_PAYMENT'; end if;
  if coalesce(trim(p_reference), '') = '' then raise exception 'REFERENCE_REQUIRED'; end if;
  update public.orders set prepay_reference = left(trim(p_reference), 120) where id = p_order;
  perform public._order_activity(p_order, 'prepay_reference_sent', 'customer', jsonb_build_object('reference', trim(p_reference)));
  perform public._notify_support(false, 'prepay_reference', 'العميل بعت إثبات تحويل للطلب #' || o.order_number,
    'المرجع: ' || trim(p_reference) || ' — المبلغ ' || o.total || ' ج.م', p_order, 'high', jsonb_build_object('title_en', 'Prepayment reference received'));
end $$;

-- support/admin confirm the money arrived → the order goes to the shop and the response timer starts now
create or replace function public.confirm_prepayment(p_order uuid, p_reference text default null)
returns public.orders language plpgsql security definer set search_path = public as $$
declare v_uid uuid := public._require_support(); o public.orders;
begin
  select * into o from public.orders where id = p_order for update;
  if not found then raise exception 'ORDER_NOT_FOUND' using errcode = 'P0002'; end if;
  if o.status <> 'AWAITING_PAYMENT' then raise exception 'ORDER_NOT_AWAITING_PAYMENT'; end if;
  o := public._change_order_status(p_order, 'PENDING', case when public.is_admin(v_uid) then 'admin' else 'support' end, 'تم تأكيد الدفع المسبق');
  -- timers are measured from created_at: restart them now (placed_at keeps the original time)
  update public.orders set payment_status = 'prepaid', prepaid_at = now(), prepaid_confirmed_by = v_uid,
         prepay_reference = coalesce(nullif(trim(p_reference), ''), prepay_reference),
         created_at = now(), merchant_notified_at = now()
   where id = p_order returning * into o;
  perform public._notify(public.shop_owner(o.shop_id), 'new_order', 'طلب جديد #' || o.order_number || ' (مدفوع مقدماً)',
    'إجمالي ' || o.total || ' ج.م — من فضلك اقبل أو ارفض الطلب', p_order, 'critical', jsonb_build_object('title_en', 'New prepaid order #' || o.order_number));
  perform public._order_activity(p_order, 'prepayment_confirmed', 'support', jsonb_build_object('by', v_uid, 'reference', o.prepay_reference));
  return o;
end $$;

-- ---------------------------------------------------------------- couriers
create or replace function public.admin_upsert_courier(p_user uuid, p_phone text, p_vehicle text, p_active boolean, p_cash_limit numeric, p_notes text default null)
returns public.couriers language plpgsql security definer set search_path = public as $$
declare v_admin uuid := public._require_admin(); c public.couriers;
begin
  insert into public.user_roles(user_id, role, granted_by) values (p_user, 'courier', v_admin) on conflict do nothing;
  insert into public.couriers(user_id, phone, vehicle, is_active, cash_limit, notes, created_by)
  values (p_user, regexp_replace(p_phone, '[^0-9+]', '', 'g'), coalesce(p_vehicle, 'motorcycle'), coalesce(p_active, true), coalesce(p_cash_limit, 1000), nullif(trim(p_notes), ''), v_admin)
  on conflict (user_id) do update set phone = excluded.phone, vehicle = excluded.vehicle, is_active = excluded.is_active,
     cash_limit = excluded.cash_limit, notes = excluded.notes, is_available = case when excluded.is_active then public.couriers.is_available else false end
  returning * into c;
  if not p_active then delete from public.user_roles where user_id = p_user and role = 'courier'; end if;
  perform public._audit('upsert_courier', 'courier', p_user::text, to_jsonb(c));
  return c;
end $$;

create or replace function public.courier_set_available(p_available boolean)
returns boolean language plpgsql security definer set search_path = public as $$
declare v_uid uuid := public._require_user();
begin
  if not public.is_courier(v_uid) then raise exception 'FORBIDDEN_COURIER_ONLY' using errcode = '42501'; end if;
  update public.couriers set is_available = p_available where user_id = v_uid;
  return p_available;
end $$;

create or replace function public.assign_courier(p_order uuid, p_courier uuid)
returns public.orders language plpgsql security definer set search_path = public as $$
declare v_uid uuid := public._require_support(); o public.orders; s public.shops; v_name text;
begin
  select * into o from public.orders where id = p_order for update;
  if not found then raise exception 'ORDER_NOT_FOUND' using errcode = 'P0002'; end if;
  if o.delivery_mode <> 'platform' or o.fulfillment <> 'delivery' then raise exception 'NOT_PLATFORM_DELIVERY'; end if;
  if o.status not in ('ACCEPTED','PREPARING','READY') then raise exception 'ORDER_NOT_READY_FOR_COURIER'; end if;
  if not public.is_courier(p_courier) then raise exception 'COURIER_NOT_ACTIVE'; end if;
  select * into s from public.shops where id = o.shop_id;
  select full_name into v_name from public.profiles where id = p_courier;
  update public.orders set courier_id = p_courier, courier_assigned_at = now(),
         courier_fee = public.setting_num('delivery', 'courier_pay', 10)
   where id = p_order returning * into o;
  perform public._notify(p_courier, 'courier_assigned', '🛵 أوردر جديد #' || o.order_number || ' من ' || s.name,
    'استلم من: ' || s.address || ' — ادفع للمحل ' || (o.subtotal - o.discount) || ' ج.م وحصّل من العميل ' || o.total || ' ج.م',
    p_order, 'critical', jsonb_build_object('title_en', 'New delivery #' || o.order_number));
  perform public._notify(public.shop_owner(o.shop_id), 'courier_on_way', 'الطيار ' || coalesce(v_name, '') || ' جاي يستلم الطلب #' || o.order_number,
    '', p_order, 'high', jsonb_build_object('title_en', 'Courier assigned to order #' || o.order_number));
  perform public._notify(o.customer_id, 'courier_assigned_customer', 'الطيار ' || coalesce(v_name, '') || ' هيوصّل طلبك #' || o.order_number,
    '', p_order, 'normal', jsonb_build_object('title_en', 'A courier will deliver order #' || o.order_number));
  perform public._order_activity(p_order, 'courier_assigned', 'support', jsonb_build_object('courier_id', p_courier, 'by', v_uid));
  return o;
end $$;

create or replace function public._require_my_delivery(p_order uuid)
returns public.orders language plpgsql security definer set search_path = public as $$
declare v_uid uuid := public._require_user(); o public.orders;
begin
  select * into o from public.orders where id = p_order for update;
  if not found or o.courier_id is distinct from v_uid or not public.is_courier(v_uid) then raise exception 'ORDER_NOT_FOUND' using errcode = 'P0002'; end if;
  return o;
end $$;

create or replace function public.courier_pickup(p_order uuid, p_paid_to_shop numeric)
returns public.orders language plpgsql security definer set search_path = public as $$
declare o public.orders;
begin
  o := public._require_my_delivery(p_order);
  if p_paid_to_shop is null or p_paid_to_shop < 0 then raise exception 'INVALID_AMOUNT'; end if;
  o := public._change_order_status(p_order, 'OUT_FOR_DELIVERY', 'courier', 'الطيار استلم الطلب ودفع للمحل ' || p_paid_to_shop || ' ج.م');
  update public.orders set picked_up_at = now(), courier_paid_shop = p_paid_to_shop where id = p_order returning * into o;
  perform public._order_activity(p_order, 'courier_picked_up', 'courier', jsonb_build_object('paid_to_shop', p_paid_to_shop));
  return o;
end $$;

create or replace function public.courier_deliver(p_order uuid, p_collected numeric)
returns public.orders language plpgsql security definer set search_path = public as $$
declare o public.orders;
begin
  o := public._require_my_delivery(p_order);
  if p_collected is null or p_collected < 0 then raise exception 'INVALID_AMOUNT'; end if;
  o := public._change_order_status(p_order, 'COMPLETED', 'courier', 'تم التسليم');
  update public.orders set delivered_at = now(),
         courier_collected = case when payment_status = 'prepaid' then 0 else p_collected end
   where id = p_order returning * into o;
  perform public._order_activity(p_order, 'courier_delivered', 'courier', jsonb_build_object('collected', o.courier_collected));
  return o;
end $$;

-- customer refused at the door: the order is cancelled and counted; after N refusals prepayment is required
create or replace function public.courier_report_refused(p_order uuid, p_note text)
returns public.orders language plpgsql security definer set search_path = public as $$
declare o public.orders; v_count int; v_limit int := public.setting_num('delivery', 'refusal_limit', 2)::int;
begin
  o := public._require_my_delivery(p_order);
  if coalesce(trim(p_note), '') = '' then raise exception 'REASON_REQUIRED'; end if;
  o := public._change_order_status(p_order, 'CANCELLED', 'courier', 'العميل رفض الاستلام: ' || trim(p_note));
  update public.orders set refused = true, delivered_at = now(), courier_collected = 0 where id = p_order returning * into o;
  perform set_config('souq.internal', 'on', true);
  update public.profiles set refusal_count = refusal_count + 1,
         requires_prepayment = requires_prepayment or refusal_count + 1 >= v_limit
   where id = o.customer_id returning refusal_count into v_count;
  perform set_config('souq.internal', 'off', true);
  perform public._order_activity(p_order, 'customer_refused', 'courier', jsonb_build_object('note', trim(p_note), 'refusal_count', v_count));
  perform public._notify_admins('customer_refused', 'عميل رفض استلام الطلب #' || o.order_number,
    o.customer_name || ' (' || v_count || ' مرة) — ' || trim(p_note), jsonb_build_object('order_id', o.id, 'title_en', 'Customer refused order #' || o.order_number));
  if v_count >= v_limit then
    perform public._notify(o.customer_id, 'prepay_required', 'الطلبات الجاية لازم تتدفع مقدماً',
      'علشان رفضت استلام طلبات قبل كده، الطلب الجاي هيتبعت للمحل بعد ما تدفعه.', null, 'high', jsonb_build_object('title_en', 'Future orders must be prepaid'));
  end if;
  return o;
end $$;

create or replace function public.admin_reset_prepayment(p_user uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  perform public._require_admin();
  update public.profiles set refusal_count = 0, requires_prepayment = false where id = p_user;
  perform public._audit('reset_prepayment', 'user', p_user::text, '{}');
end $$;

-- ---------------------------------------------------------------- courier money
-- per delivered order the courier: paid the shop X, collected Y from the customer, earns F.
-- cash he owes the platform = collected - paid_to_shop - fee (negative = platform owes him).
create or replace function public.courier_ledger(p_courier uuid default null)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_uid uuid := public._require_user(); v_c uuid := coalesce(p_courier, v_uid); v jsonb; v_tz text := 'Africa/Cairo';
begin
  if v_c <> v_uid and not public.is_support(v_uid) then raise exception 'FORBIDDEN' using errcode = '42501'; end if;
  select jsonb_build_object(
    'today_delivered', count(*) filter (where o.status = 'COMPLETED' and (o.delivered_at at time zone v_tz)::date = (now() at time zone v_tz)::date),
    'today_earnings', coalesce(sum(o.courier_fee) filter (where o.status = 'COMPLETED' and (o.delivered_at at time zone v_tz)::date = (now() at time zone v_tz)::date), 0),
    'total_delivered', count(*) filter (where o.status = 'COMPLETED'),
    'total_refused', count(*) filter (where o.refused),
    'total_earnings', coalesce(sum(o.courier_fee) filter (where o.status = 'COMPLETED'), 0),
    'paid_to_shops', coalesce(sum(o.courier_paid_shop), 0),
    'collected', coalesce(sum(o.courier_collected), 0),
    'owed_to_platform', coalesce(sum(coalesce(o.courier_collected, 0) - coalesce(o.courier_paid_shop, 0)
                         - case when o.status = 'COMPLETED' then coalesce(o.courier_fee, 0) else 0 end)
                         filter (where o.picked_up_at is not null), 0),
    'settled', (select coalesce(sum(amount), 0) from public.courier_settlements where courier_id = v_c),
    'active', count(*) filter (where o.status in ('ACCEPTED','PREPARING','READY','OUT_FOR_DELIVERY')))
  into v from public.orders o where o.courier_id = v_c;
  return v || jsonb_build_object('balance', (v ->> 'owed_to_platform')::numeric - (v ->> 'settled')::numeric);
end $$;

create or replace function public.admin_record_courier_settlement(p_courier uuid, p_amount numeric, p_note text default null)
returns public.courier_settlements language plpgsql security definer set search_path = public as $$
declare v_admin uuid := public._require_admin(); r public.courier_settlements;
begin
  if p_amount is null or p_amount = 0 then raise exception 'INVALID_AMOUNT'; end if;
  insert into public.courier_settlements(courier_id, amount, note, recorded_by) values (p_courier, p_amount, nullif(trim(p_note), ''), v_admin) returning * into r;
  perform public._audit('courier_settlement', 'courier', p_courier::text, to_jsonb(r));
  return r;
end $$;

create or replace function public.admin_couriers_overview()
returns table (user_id uuid, full_name text, phone text, vehicle text, is_active boolean, is_available boolean, cash_limit numeric,
               active_orders int, delivered_today int, ledger jsonb)
language plpgsql stable security definer set search_path = public as $$
begin
  perform public._require_support();
  return query
  select c.user_id, p.full_name, c.phone, c.vehicle, c.is_active, c.is_available, c.cash_limit,
         (select count(*)::int from public.orders o where o.courier_id = c.user_id and o.status in ('ACCEPTED','PREPARING','READY','OUT_FOR_DELIVERY')),
         (select count(*)::int from public.orders o where o.courier_id = c.user_id and o.status = 'COMPLETED'
            and (o.delivered_at at time zone 'Africa/Cairo')::date = (now() at time zone 'Africa/Cairo')::date),
         public.courier_ledger(c.user_id)
    from public.couriers c join public.profiles p on p.id = c.user_id
   order by c.is_active desc, c.is_available desc, p.full_name;
end $$;

-- orders waiting for / out with a courier (dispatch board)
create or replace function public.dispatch_board()
returns table (order_id uuid, order_number bigint, status public.order_status, created_at timestamptz, accepted_at timestamptz,
               estimated_ready_at timestamptz, total numeric, food_cost numeric, shop_name text, shop_address text, shop_phone text,
               shop_lat double precision, shop_lng double precision, customer_name text, delivery_address text,
               courier_id uuid, courier_name text, courier_assigned_at timestamptz, picked_up_at timestamptz, payment_status text)
language plpgsql stable security definer set search_path = public as $$
begin
  perform public._require_support();
  return query
  select o.id, o.order_number, o.status, o.created_at, o.accepted_at, o.estimated_ready_at, o.total, o.subtotal - o.discount,
         s.name, s.address, s.phone, s.lat, s.lng, o.customer_name, o.delivery_address,
         o.courier_id, cp.full_name, o.courier_assigned_at, o.picked_up_at, o.payment_status
    from public.orders o join public.shops s on s.id = o.shop_id left join public.profiles cp on cp.id = o.courier_id
   where o.delivery_mode = 'platform' and o.fulfillment = 'delivery'
     and o.status in ('PENDING','ESCALATED','ACCEPTED','PREPARING','READY','OUT_FOR_DELIVERY')
   order by (o.courier_id is null and o.status in ('ACCEPTED','PREPARING','READY')) desc, o.created_at;
end $$;

create or replace function public.get_order_courier(p_order uuid)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('name', p.full_name, 'phone', c.phone, 'vehicle', c.vehicle)
    from public.orders o join public.couriers c on c.user_id = o.courier_id join public.profiles p on p.id = o.courier_id
   where o.id = p_order and public.can_view_order(p_order)
$$;

create or replace function public.admin_set_delivery_mode(p_shop uuid, p_mode text)
returns void language plpgsql security definer set search_path = public as $$
begin
  perform public._require_admin();
  if p_mode not in ('self', 'platform') then raise exception 'INVALID_MODE'; end if;
  update public.shops set delivery_mode = p_mode, offers_delivery = case when p_mode = 'platform' then true else offers_delivery end where id = p_shop;
  perform public._audit('set_delivery_mode', 'shop', p_shop::text, jsonb_build_object('mode', p_mode));
end $$;

-- ---------------------------------------------------------------- RLS
alter table public.couriers enable row level security;
alter table public.courier_settlements enable row level security;
drop policy if exists couriers_read on public.couriers;
create policy couriers_read on public.couriers for select using (user_id = auth.uid() or public.is_support());
drop policy if exists settlements_read on public.courier_settlements;
create policy settlements_read on public.courier_settlements for select using (courier_id = auth.uid() or public.is_admin());
drop policy if exists orders_read on public.orders;
create policy orders_read on public.orders for select
  using (customer_id = auth.uid() or public.owns_shop(shop_id) or public.is_support() or courier_id = auth.uid());

-- ---------------------------------------------------------------- privileges
grant select, insert, update, delete on public.couriers, public.courier_settlements to anon, authenticated;
grant all on public.couriers, public.courier_settlements to service_role;
grant usage, select on all sequences in schema public to anon, authenticated, service_role;
revoke execute on function public._require_my_delivery(uuid) from public, anon, authenticated;
grant execute on function public.is_courier(uuid), public.can_view_order(uuid) to anon, authenticated;
grant execute on function public.customer_prepay_reference(uuid, text), public.confirm_prepayment(uuid, text),
  public.admin_upsert_courier(uuid, text, text, boolean, numeric, text), public.courier_set_available(boolean),
  public.assign_courier(uuid, uuid), public.courier_pickup(uuid, numeric), public.courier_deliver(uuid, numeric),
  public.courier_report_refused(uuid, text), public.admin_reset_prepayment(uuid), public.courier_ledger(uuid),
  public.admin_record_courier_settlement(uuid, numeric, text), public.admin_couriers_overview(), public.dispatch_board(),
  public.get_order_courier(uuid), public.admin_set_delivery_mode(uuid, text), public.customer_cancel_order(uuid, text),
  public.merchant_update_order_status(uuid, public.order_status, text)
  to authenticated;
grant execute on all functions in schema public to service_role;
