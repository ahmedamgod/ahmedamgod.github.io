-- =====================================================================
-- Migration 3: order creation, status workflow, smart escalation engine
-- =====================================================================

-- ---------------------------------------------------------------- transition rules
-- Single source of truth for which role may move an order between states.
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
    when 'customer' then p_from in ('PENDING','ESCALATED') and p_to = 'CANCELLED'
    -- support may cancel ONLY an unconfirmed order and ONLY at the customer's request
    when 'support'  then p_from in ('PENDING','ESCALATED') and p_to = 'CANCELLED'
    when 'admin'    then p_from not in ('COMPLETED','CANCELLED','REJECTED') and p_to = 'CANCELLED'
    when 'system'   then p_from = 'PENDING' and p_to = 'ESCALATED'
    else false
  end
$$;

-- Defence in depth: status can only change inside _change_order_status().
create or replace function public.tg_guard_order_status()
returns trigger language plpgsql as $$
begin
  if new.status is distinct from old.status then
    if coalesce(current_setting('souq.status_change', true), '') <> 'on' then
      raise exception 'ORDER_STATUS_DIRECT_UPDATE_FORBIDDEN' using errcode = '42501';
    end if;
  end if;
  -- monetary fields are immutable after creation
  if new.subtotal <> old.subtotal or new.total <> old.total or new.discount <> old.discount
     or new.delivery_fee <> old.delivery_fee or new.customer_id <> old.customer_id or new.shop_id <> old.shop_id then
    raise exception 'ORDER_IMMUTABLE_FIELDS' using errcode = '42501';
  end if;
  return new;
end $$;
create trigger orders_guard_status before update on public.orders
  for each row execute function public.tg_guard_order_status();

create or replace function public._order_activity(p_order uuid, p_event text, p_role text, p_details jsonb default '{}')
returns void language sql security definer set search_path = public as $$
  insert into public.order_activity(order_id, event, actor_id, actor_role, details)
  values (p_order, p_event, auth.uid(), p_role, coalesce(p_details, '{}'))
$$;

create or replace function public._status_label_ar(p public.order_status)
returns text language sql immutable as $$
  select case p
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

-- ---------------------------------------------------------------- core state machine
create or replace function public._change_order_status(
  p_order uuid, p_to public.order_status, p_role text, p_note text default null)
returns public.orders language plpgsql security definer set search_path = public as $$
declare
  o public.orders;
  v_from public.order_status;
  v_merchant uuid;
  v_esc public.order_escalations;
begin
  select * into o from public.orders where id = p_order for update;
  if not found then raise exception 'ORDER_NOT_FOUND' using errcode = 'P0002'; end if;
  v_from := o.status;

  if v_from = p_to then
    raise exception 'ORDER_ALREADY_%', p_to using errcode = 'P0001';
  end if;
  if not public.order_transition_allowed(v_from, p_to, p_role, o.fulfillment) then
    raise exception 'INVALID_TRANSITION:%->%:%', v_from, p_to, p_role using errcode = 'P0001';
  end if;

  perform set_config('souq.status_change', 'on', true);
  update public.orders set
    status        = p_to,
    responded_at  = case when p_to in ('ACCEPTED','REJECTED') and responded_at is null then now() else responded_at end,
    accepted_at   = case when p_to = 'ACCEPTED' then now() else accepted_at end,
    escalated_at  = case when p_to = 'ESCALATED' then now() else escalated_at end,
    completed_at  = case when p_to = 'COMPLETED' then now() else completed_at end,
    cancelled_at  = case when p_to = 'CANCELLED' then now() else cancelled_at end,
    cancelled_by_role = case when p_to = 'CANCELLED' then p_role else cancelled_by_role end,
    cancel_reason = case when p_to = 'CANCELLED' then p_note else cancel_reason end,
    reject_reason = case when p_to = 'REJECTED' then p_note else reject_reason end
  where id = p_order
  returning * into o;
  perform set_config('souq.status_change', 'off', true);

  insert into public.order_status_history(order_id, from_status, to_status, actor_id, actor_role, note)
  values (p_order, v_from, p_to, auth.uid(), p_role, p_note);

  -- give reserved stock back
  if p_to in ('REJECTED', 'CANCELLED') then
    update public.inventory i set quantity = i.quantity + x.qty
      from (select product_id, sum(quantity) qty from public.order_items where order_id = p_order group by product_id) x
     where i.product_id = x.product_id and i.quantity is not null;
    if o.coupon_id is not null then
      update public.coupons set used_count = greatest(used_count - 1, 0) where id = o.coupon_id;
    end if;
  end if;

  -- close any open escalation once the order no longer waits for the merchant
  if p_to in ('ACCEPTED', 'REJECTED', 'CANCELLED') then
    update public.order_escalations set
      status = 'resolved', resolved_at = now(), lock_expires_at = null,
      resolution = case p_to when 'ACCEPTED' then 'merchant_accepted'
                             when 'REJECTED' then 'merchant_rejected'
                             else 'cancelled_by_' || p_role end
    where order_id = p_order and status <> 'resolved'
    returning * into v_esc;
    if v_esc.id is not null then
      update public.employee_assignments set released_at = now(), release_reason = 'order_resolved'
       where escalation_id = v_esc.id and released_at is null;
      if v_esc.assigned_to is not null then
        perform public._notify(v_esc.assigned_to, 'escalation_resolved',
          'تم حل الطلب #' || o.order_number, public._status_label_ar(p_to), p_order, 'normal',
          jsonb_build_object('status', p_to, 'title_en', 'Order #' || o.order_number || ' resolved'));
      end if;
    end if;
  end if;

  -- commission is earned only on completed orders
  if p_to = 'COMPLETED' and o.commission_rate > 0 then
    insert into public.commissions(order_id, shop_id, order_total, rate, amount)
    values (o.id, o.shop_id, o.subtotal - o.discount, o.commission_rate,
            round((o.subtotal - o.discount) * o.commission_rate, 2))
    on conflict (order_id) do nothing;
  end if;

  -- customer is told about every change (except the internal escalation, handled by the engine)
  if p_to <> 'ESCALATED' then
    perform public._notify(o.customer_id, 'order_status',
      'طلب #' || o.order_number || ': ' || public._status_label_ar(p_to),
      coalesce(p_note, ''), p_order, case when p_to in ('ACCEPTED','REJECTED','OUT_FOR_DELIVERY') then 'high' else 'normal' end,
      jsonb_build_object('status', p_to, 'title_en', 'Order #' || o.order_number || ': ' || p_to));
  end if;
  -- merchant is told when somebody else cancels
  if p_to = 'CANCELLED' and p_role <> 'merchant' then
    v_merchant := public.shop_owner(o.shop_id);
    perform public._notify(v_merchant, 'order_cancelled', 'تم إلغاء الطلب #' || o.order_number,
      coalesce(p_note, ''), p_order, 'high', jsonb_build_object('by', p_role, 'title_en', 'Order #' || o.order_number || ' cancelled'));
  end if;

  return o;
end $$;

-- ---------------------------------------------------------------- order placement
create or replace function public.place_order(
  p_shop_id uuid,
  p_items jsonb,                       -- [{"product_id": "...", "quantity": 2}, ...]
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
  r record;
begin
  if p_client_request_id is null then raise exception 'CLIENT_REQUEST_ID_REQUIRED'; end if;

  -- idempotency: a retried / double-clicked submission returns the original order
  select * into v_existing from public.orders where customer_id = v_uid and client_request_id = p_client_request_id;
  if found then
    return jsonb_build_object('id', v_existing.id, 'order_number', v_existing.order_number, 'duplicate', true);
  end if;

  select * into v_profile from public.profiles where id = v_uid;
  if coalesce(v_profile.phone, '') = '' then raise exception 'PROFILE_PHONE_REQUIRED'; end if;
  if coalesce(trim(v_profile.full_name), '') = '' then raise exception 'PROFILE_NAME_REQUIRED'; end if;

  select count(*) into v_open_count from public.orders
   where customer_id = v_uid and status in ('PENDING','ESCALATED');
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

  -- normalise items (merge duplicates), lock products + inventory, price from the DB only
  create temporary table if not exists _cart (product_id uuid primary key, quantity int, name text, price numeric(10,2)) on commit drop;
  truncate _cart;
  insert into _cart(product_id, quantity)
  select (e ->> 'product_id')::uuid, sum((e ->> 'quantity')::int)
    from jsonb_array_elements(p_items) e group by 1;
  if exists (select 1 from _cart where quantity is null or quantity < 1 or quantity > 999) then
    raise exception 'INVALID_QUANTITY';
  end if;

  -- lock rows in a stable order to avoid deadlocks between concurrent orders
  perform 1 from public.products where id in (select product_id from _cart) order by id for update;
  perform 1 from public.inventory where product_id in (select product_id from _cart) order by product_id for update;
  for r in
    select c.product_id, c.quantity, p.name, p.price, p.is_available, p.is_deleted, p.shop_id, i.quantity as stock
      from _cart c
      left join public.products p on p.id = c.product_id
      left join public.inventory i on i.product_id = c.product_id
     order by c.product_id
  loop
    if r.shop_id is null or r.shop_id <> p_shop_id or r.is_deleted then
      raise exception 'PRODUCT_NOT_IN_SHOP:%', r.product_id;
    end if;
    if not r.is_available then raise exception 'PRODUCT_UNAVAILABLE:%', r.name; end if;
    if r.stock is not null and r.stock < r.quantity then
      raise exception 'INSUFFICIENT_STOCK:%:%', r.name, r.stock;
    end if;
    update _cart set name = r.name, price = r.price where product_id = r.product_id;
    v_subtotal := v_subtotal + r.price * r.quantity;
  end loop;

  if v_subtotal < v_shop.min_order then raise exception 'BELOW_MIN_ORDER:%', v_shop.min_order; end if;
  if p_fulfillment = 'delivery' then v_fee := v_shop.delivery_fee; end if;

  -- coupon (shop coupon or platform-wide coupon)
  if coalesce(trim(p_coupon_code), '') <> '' then
    select * into v_coupon from public.coupons
     where code = upper(trim(p_coupon_code)) and is_active
       and (shop_id = p_shop_id or shop_id is null)
       and starts_at <= now() and (ends_at is null or ends_at > now())
     order by shop_id nulls last limit 1
     for update;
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
      merchant_notified_at)
  values (p_client_request_id, v_uid, p_shop_id, p_fulfillment,
      v_subtotal, v_discount, v_fee, v_subtotal - v_discount + v_fee, v_coupon.id, v_rate,
      v_profile.full_name, v_profile.phone,
      case when p_fulfillment = 'delivery' then trim(p_delivery_address) end,
      p_delivery_lat, p_delivery_lng, coalesce(p_neighborhood_id, v_profile.neighborhood_id),
      nullif(trim(p_notes), ''), now())
  on conflict (customer_id, client_request_id) do nothing
  returning id, order_number into v_order_id, v_order_number;

  if v_order_id is null then   -- lost a race with an identical concurrent request
    select * into v_existing from public.orders where customer_id = v_uid and client_request_id = p_client_request_id;
    return jsonb_build_object('id', v_existing.id, 'order_number', v_existing.order_number, 'duplicate', true);
  end if;

  insert into public.order_items(order_id, product_id, product_name, unit_price, quantity, line_total)
  select v_order_id, product_id, name, price, quantity, price * quantity from _cart;

  update public.inventory i set quantity = i.quantity - c.quantity
    from _cart c where i.product_id = c.product_id and i.quantity is not null;

  insert into public.order_status_history(order_id, from_status, to_status, actor_id, actor_role, note)
  values (v_order_id, null, 'PENDING', v_uid, 'customer', null);
  perform public._order_activity(v_order_id, 'order_created', 'customer',
    jsonb_build_object('total', v_subtotal - v_discount + v_fee, 'items', (select count(*) from _cart)));

  -- STEP 2 + 4: the merchant is notified immediately (realtime + sound in the dashboard)
  perform public._notify(public.shop_owner(p_shop_id), 'new_order',
    'طلب جديد #' || v_order_number,
    'إجمالي ' || (v_subtotal - v_discount + v_fee) || ' ج.م — من فضلك اقبل أو ارفض الطلب',
    v_order_id, 'critical',
    jsonb_build_object('title_en', 'New order #' || v_order_number));
  perform public._order_activity(v_order_id, 'merchant_notified', 'system', '{}');

  perform public._notify(v_uid, 'order_placed', 'تم إرسال طلبك #' || v_order_number,
    'الطلب وصل للمحل وفي انتظار تأكيده', v_order_id, 'normal',
    jsonb_build_object('title_en', 'Order #' || v_order_number || ' sent'));

  return jsonb_build_object('id', v_order_id, 'order_number', v_order_number, 'duplicate', false);
end $$;

-- ---------------------------------------------------------------- role-specific actions
create or replace function public.merchant_respond_order(p_order uuid, p_accept boolean, p_reason text default null)
returns public.orders language plpgsql security definer set search_path = public as $$
declare v_uid uuid := public._require_user(); o public.orders;
begin
  select * into o from public.orders where id = p_order;
  if not found or not public.owns_shop(o.shop_id, v_uid) then raise exception 'ORDER_NOT_FOUND' using errcode = 'P0002'; end if;
  if not p_accept and coalesce(trim(p_reason), '') = '' then raise exception 'REJECT_REASON_REQUIRED'; end if;
  o := public._change_order_status(p_order, case when p_accept then 'ACCEPTED' else 'REJECTED' end::public.order_status,
                                   'merchant', nullif(trim(p_reason), ''));
  perform public._order_activity(p_order, case when p_accept then 'merchant_accepted' else 'merchant_rejected' end, 'merchant',
    jsonb_build_object('response_seconds', round(extract(epoch from (o.responded_at - o.created_at)))));
  return o;
end $$;

create or replace function public.merchant_update_order_status(p_order uuid, p_status public.order_status, p_note text default null)
returns public.orders language plpgsql security definer set search_path = public as $$
declare v_uid uuid := public._require_user(); o public.orders;
begin
  select * into o from public.orders where id = p_order;
  if not found or not public.owns_shop(o.shop_id, v_uid) then raise exception 'ORDER_NOT_FOUND' using errcode = 'P0002'; end if;
  if p_status in ('ACCEPTED','REJECTED') then
    return public.merchant_respond_order(p_order, p_status = 'ACCEPTED', p_note);
  end if;
  if p_status = 'CANCELLED' and coalesce(trim(p_note), '') = '' then raise exception 'CANCEL_REASON_REQUIRED'; end if;
  return public._change_order_status(p_order, p_status, 'merchant', nullif(trim(p_note), ''));
end $$;

create or replace function public.customer_cancel_order(p_order uuid, p_reason text default null)
returns public.orders language plpgsql security definer set search_path = public as $$
declare v_uid uuid := public._require_user(); o public.orders;
begin
  select * into o from public.orders where id = p_order;
  if not found or o.customer_id <> v_uid then raise exception 'ORDER_NOT_FOUND' using errcode = 'P0002'; end if;
  if o.status not in ('PENDING','ESCALATED') then raise exception 'ORDER_ALREADY_CONFIRMED_CANNOT_CANCEL'; end if;
  return public._change_order_status(p_order, 'CANCELLED', 'customer', coalesce(nullif(trim(p_reason), ''), 'ألغاه العميل'));
end $$;

-- ---------------------------------------------------------------- smart escalation engine
-- Called every few seconds by pg_cron (see migration 5). Idempotent and safe
-- to call concurrently: rows are claimed with FOR UPDATE SKIP LOCKED and
-- every step is recorded with its own timestamp, so nothing fires twice.
-- All timing uses the database clock; no browser countdown is involved.
create or replace function public.process_order_timers()
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_reminder int := public.setting_num('order_timers', 'reminder_seconds', 30)::int;
  v_escalate int := public.setting_num('order_timers', 'escalation_seconds', 60)::int;
  v_supervisor int := public.setting_num('order_timers', 'supervisor_seconds', 180)::int;
  v_n_rem int := 0; v_n_esc int := 0; v_n_sup int := 0; v_n_locks int := 0;
  o record; v_shop public.shops;
begin
  -- 30 s: reminder to merchant
  for o in
    select * from public.orders
     where status = 'PENDING' and reminder_sent_at is null
       and created_at <= now() - make_interval(secs => v_reminder)
       and created_at >  now() - make_interval(secs => v_escalate)
     for update skip locked
  loop
    update public.orders set reminder_sent_at = now() where id = o.id;
    perform public._notify(public.shop_owner(o.shop_id), 'order_reminder',
      'تذكير: الطلب #' || o.order_number || ' مستني ردك',
      'لو مفيش رد خلال ' || (v_escalate - v_reminder) || ' ثانية هيتحول لفريق المتابعة',
      o.id, 'critical', jsonb_build_object('title_en', 'Reminder: order #' || o.order_number || ' is waiting'));
    perform public._order_activity(o.id, 'merchant_reminder_sent', 'system',
      jsonb_build_object('after_seconds', v_reminder));
    v_n_rem := v_n_rem + 1;
  end loop;

  -- 60 s: escalate to the Order Control Center
  for o in
    select * from public.orders
     where status = 'PENDING' and created_at <= now() - make_interval(secs => v_escalate)
     for update skip locked
  loop
    perform public._change_order_status(o.id, 'ESCALATED', 'system',
      'لا يوجد رد من المحل خلال ' || v_escalate || ' ثانية');
    insert into public.order_escalations(order_id, escalated_at) values (o.id, now())
      on conflict (order_id) do nothing;
    select * into v_shop from public.shops where id = o.shop_id;
    perform public._notify_support(false, 'order_escalated',
      'طلب متأخر #' || o.order_number || ' — ' || v_shop.name,
      'المحل لم يرد. اتصل بالمحل: ' || v_shop.phone, o.id, 'critical',
      jsonb_build_object('title_en', 'Escalated order #' || o.order_number));
    -- the customer is informed about the delay automatically
    update public.orders set customer_delay_notified_at = now() where id = o.id;
    perform public._notify(o.customer_id, 'order_delayed',
      'طلبك #' || o.order_number || ' متأخر شوية',
      'المحل لسه مأكدش الطلب، وفريق المتابعة بيتواصل معاه دلوقتي. تقدر تلغي الطلب لو حابب.',
      o.id, 'high', jsonb_build_object('title_en', 'Your order #' || o.order_number || ' is delayed'));
    perform public._notify(public.shop_owner(o.shop_id), 'order_escalated_merchant',
      'الطلب #' || o.order_number || ' اتحول لفريق المتابعة',
      'لسه تقدر تقبل أو ترفض الطلب من لوحة التحكم', o.id, 'critical',
      jsonb_build_object('title_en', 'Order #' || o.order_number || ' escalated'));
    perform public._order_activity(o.id, 'escalated_to_support', 'system', jsonb_build_object('after_seconds', v_escalate));
    perform public._order_activity(o.id, 'customer_delay_notified', 'system', '{}');
    v_n_esc := v_n_esc + 1;
  end loop;

  -- 3 min: notify supervisors if still unresolved
  for o in
    select ord.* from public.orders ord
     where ord.status = 'ESCALATED' and ord.supervisor_notified_at is null
       and ord.created_at <= now() - make_interval(secs => v_supervisor)
     for update skip locked
  loop
    update public.orders set supervisor_notified_at = now() where id = o.id;
    update public.order_escalations set level = 'supervisor', supervisor_notified_at = now() where order_id = o.id;
    perform public._notify_support(true, 'order_supervisor_alert',
      'تنبيه مشرف: الطلب #' || o.order_number || ' بدون حل',
      'مر أكثر من ' || (v_supervisor / 60.0)::numeric(5,1) || ' دقيقة بدون رد من المحل', o.id, 'critical',
      jsonb_build_object('title_en', 'Supervisor alert: order #' || o.order_number));
    perform public._order_activity(o.id, 'supervisor_notified', 'system', jsonb_build_object('after_seconds', v_supervisor));
    v_n_sup := v_n_sup + 1;
  end loop;

  -- expired handling locks are released so another employee can pick the order up
  with expired as (
    update public.order_escalations set assigned_to = null, lock_expires_at = null, status = 'open'
     where status = 'in_progress' and lock_expires_at < now()
    returning id, order_id)
  , closed as (
    update public.employee_assignments a set released_at = now(), release_reason = 'lock_expired'
      from expired e where a.escalation_id = e.id and a.released_at is null
    returning a.order_id)
  select count(*) into v_n_locks from expired;

  return jsonb_build_object('reminders', v_n_rem, 'escalated', v_n_esc,
                            'supervisor_alerts', v_n_sup, 'locks_released', v_n_locks, 'at', now());
end $$;

-- housekeeping: subscriptions, featured placements, sponsored products
create or replace function public.process_housekeeping()
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_subs int; v_feat int; v_spon int;
begin
  update public.subscriptions set status = 'expired' where status = 'active' and ends_at is not null and ends_at < now();
  get diagnostics v_subs = row_count;
  update public.shops set is_featured = false where is_featured and featured_until is not null and featured_until < now();
  get diagnostics v_feat = row_count;
  update public.products set is_sponsored = false where is_sponsored and sponsored_until is not null and sponsored_until < now();
  get diagnostics v_spon = row_count;
  return jsonb_build_object('subscriptions_expired', v_subs, 'featured_expired', v_feat, 'sponsored_expired', v_spon);
end $$;

-- ---------------------------------------------------------------- reviews
create or replace function public.submit_review(p_order uuid, p_rating int, p_comment text default null)
returns public.reviews language plpgsql security definer set search_path = public as $$
declare v_uid uuid := public._require_user(); o public.orders; r public.reviews;
begin
  select * into o from public.orders where id = p_order;
  if not found or o.customer_id <> v_uid then raise exception 'ORDER_NOT_FOUND' using errcode = 'P0002'; end if;
  if o.status <> 'COMPLETED' then raise exception 'REVIEW_ONLY_COMPLETED_ORDERS'; end if;
  if p_rating not between 1 and 5 then raise exception 'INVALID_RATING'; end if;
  insert into public.reviews(shop_id, order_id, customer_id, customer_name, rating, comment)
  values (o.shop_id, o.id, v_uid, split_part(o.customer_name, ' ', 1), p_rating, nullif(trim(p_comment), ''))
  on conflict (order_id) do update set rating = excluded.rating, comment = excluded.comment, created_at = now()
  returning * into r;
  perform public._notify(public.shop_owner(o.shop_id), 'new_review', 'تقييم جديد ' || p_rating || '/5',
    coalesce(left(p_comment, 140), ''), o.id, 'normal', jsonb_build_object('title_en', 'New review ' || p_rating || '/5'));
  return r;
end $$;

create or replace function public.merchant_reply_review(p_review uuid, p_reply text)
returns public.reviews language plpgsql security definer set search_path = public as $$
declare v_uid uuid := public._require_user(); r public.reviews;
begin
  select * into r from public.reviews where id = p_review;
  if not found or not public.owns_shop(r.shop_id, v_uid) then raise exception 'REVIEW_NOT_FOUND' using errcode = 'P0002'; end if;
  update public.reviews set merchant_reply = nullif(trim(p_reply), ''), replied_at = now() where id = p_review returning * into r;
  return r;
end $$;
