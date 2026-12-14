-- Who moves an order:
--   * the shop: accept, preparing, ready (and "on the way" only when it delivers itself)
--   * the courier: "on the way" (picked up) and "handed over" for platform deliveries
--   * the customer: "received" -> COMPLETED. Nobody else can complete an order.
-- When the courier / shop hands the order over, the customer is asked "did you get it?".
-- Yes -> completed. No -> the order is flagged and support + admins + shop are told.
-- No answer within orders.auto_confirm_minutes (default 120) -> completed automatically,
-- so courier pay, commissions and reports never stay stuck. Admin can complete a disputed order.
-- Idempotent.

alter table public.orders add column if not exists handed_over_at timestamptz;
alter table public.orders add column if not exists handed_over_by text;
alter table public.orders add column if not exists receipt_disputed_at timestamptz;
alter table public.orders add column if not exists receipt_dispute_note text;
alter table public.orders add column if not exists receipt_confirmed_by text;   -- customer | auto | admin

update public.app_settings set value = jsonb_build_object('auto_confirm_minutes', 120) || value where key = 'orders';
insert into public.app_settings(key, value) values ('orders', '{"auto_confirm_minutes": 120}')
  on conflict (key) do nothing;

create or replace function public.order_transition_allowed(p_from order_status, p_to order_status, p_role text, p_fulfillment fulfillment_type)
returns boolean language sql immutable as $$
  select case p_role
    when 'merchant' then
      (p_from in ('PENDING','ESCALATED') and p_to in ('ACCEPTED','REJECTED'))
      or (p_from = 'ACCEPTED'  and p_to in ('PREPARING','CANCELLED'))
      or (p_from = 'PREPARING' and p_to in ('READY','CANCELLED'))
      or (p_from = 'READY' and p_to = 'OUT_FOR_DELIVERY' and p_fulfillment = 'delivery')
    when 'customer' then
      (p_from in ('AWAITING_PAYMENT','PENDING','ESCALATED') and p_to = 'CANCELLED')
      or (p_from = 'OUT_FOR_DELIVERY' and p_to = 'COMPLETED' and p_fulfillment = 'delivery')
      or (p_from = 'READY' and p_to = 'COMPLETED' and p_fulfillment = 'pickup')
    when 'support'  then (p_from in ('AWAITING_PAYMENT','PENDING','ESCALATED') and p_to = 'CANCELLED') or (p_from = 'AWAITING_PAYMENT' and p_to = 'PENDING')
    when 'admin'    then (p_from not in ('COMPLETED','CANCELLED','REJECTED') and p_to = 'CANCELLED') or (p_from = 'AWAITING_PAYMENT' and p_to = 'PENDING')
                      or (p_from in ('READY','OUT_FOR_DELIVERY') and p_to = 'COMPLETED')
    when 'system'   then (p_from = 'PENDING' and p_to = 'ESCALATED') or (p_from in ('READY','OUT_FOR_DELIVERY') and p_to = 'COMPLETED')
    when 'courier'  then (p_from in ('ACCEPTED','PREPARING','READY') and p_to = 'OUT_FOR_DELIVERY')
                      or (p_from = 'OUT_FOR_DELIVERY' and p_to = 'CANCELLED')
    else false
  end
$$;

-- shop / courier: "I handed the order to the customer" -> ask the customer
create or replace function public._hand_over(p_order uuid, p_by text)
returns public.orders language plpgsql security definer set search_path = public as $$
declare o public.orders; s public.shops;
begin
  select * into o from public.orders where id = p_order for update;
  if o.status not in ('READY','OUT_FOR_DELIVERY')
     or (o.fulfillment = 'delivery' and o.status <> 'OUT_FOR_DELIVERY') then
    raise exception 'INVALID_TRANSITION:%->COMPLETED:%', o.status, p_by using errcode = 'P0001';
  end if;
  if o.handed_over_at is not null then return o; end if;
  update public.orders set handed_over_at = now(), handed_over_by = p_by where id = p_order returning * into o;
  select * into s from public.shops where id = o.shop_id;
  perform public._notify(o.customer_id, 'confirm_receipt',
    case when p_by = 'courier' then 'الطيار بيقول إنه سلّمك طلبك #' else s.name || ' بيقول إنه سلّمك طلبك #' end || o.order_number,
    'استلمت الطلب؟ دوس "استلمت" أو "ما استلمتش" في صفحة الطلب.', p_order, 'critical',
    jsonb_build_object('title_en', 'Did you receive order #' || o.order_number || '?'));
  perform public._order_activity(p_order, 'handed_over', p_by, '{}'::jsonb);
  return o;
end $$;

create or replace function public.merchant_update_order_status(p_order uuid, p_status order_status, p_note text default null)
returns public.orders language plpgsql security definer set search_path = public as $$
declare v_uid uuid := public._require_user(); o public.orders;
begin
  select * into o from public.orders where id = p_order;
  if not found or not (public.owns_shop(o.shop_id, v_uid) or public.is_admin(v_uid)) then raise exception 'ORDER_NOT_FOUND' using errcode = 'P0002'; end if;
  if p_status in ('ACCEPTED','REJECTED') then return public.merchant_respond_order(p_order, p_status = 'ACCEPTED', p_note, null); end if;
  if o.delivery_mode = 'platform' and o.fulfillment = 'delivery' and p_status in ('OUT_FOR_DELIVERY','COMPLETED') then
    raise exception 'PLATFORM_COURIER_HANDLES_DELIVERY';
  end if;
  -- the shop can't complete an order: it says it handed it over, the customer confirms
  if p_status = 'COMPLETED' then return public._hand_over(p_order, 'merchant'); end if;
  if p_status = 'CANCELLED' and coalesce(trim(p_note), '') = '' then raise exception 'CANCEL_REASON_REQUIRED'; end if;
  return public._change_order_status(p_order, p_status, 'merchant', nullif(trim(p_note), ''));
end $$;

-- courier: delivered and collected the cash -> the customer confirms
create or replace function public.courier_deliver(p_order uuid, p_collected numeric)
returns public.orders language plpgsql security definer set search_path = public as $$
declare o public.orders;
begin
  o := public._require_my_delivery(p_order);
  if p_collected is null or p_collected < 0 then raise exception 'INVALID_AMOUNT'; end if;
  if o.status <> 'OUT_FOR_DELIVERY' then raise exception 'INVALID_TRANSITION:%->COMPLETED:courier', o.status using errcode = 'P0001'; end if;
  update public.orders set delivered_at = now(),
         courier_collected = case when payment_status = 'prepaid' then 0 else p_collected end
   where id = p_order;
  o := public._hand_over(p_order, 'courier');
  perform public._order_activity(p_order, 'courier_delivered', 'courier', jsonb_build_object('collected', o.courier_collected));
  return o;
end $$;

-- customer: received (completes the order) or not received (flags it)
create or replace function public.customer_confirm_receipt(p_order uuid, p_received boolean, p_note text default null)
returns public.orders language plpgsql security definer set search_path = public as $$
declare v_uid uuid := public._require_user(); o public.orders; s public.shops; v_msg text;
begin
  select * into o from public.orders where id = p_order for update;
  if not found or o.customer_id <> v_uid then raise exception 'ORDER_NOT_FOUND' using errcode = 'P0002'; end if;
  if o.status = 'COMPLETED' then return o; end if;
  if p_received then
    if not public.order_transition_allowed(o.status, 'COMPLETED', 'customer', o.fulfillment) then
      raise exception 'RECEIPT_NOT_YET' using errcode = 'P0001';
    end if;
    o := public._change_order_status(p_order, 'COMPLETED', 'customer', 'العميل أكد إنه استلم الطلب');
    update public.orders set receipt_confirmed_by = 'customer', delivered_at = coalesce(delivered_at, now()),
           handed_over_at = coalesce(handed_over_at, now()), receipt_disputed_at = null
     where id = p_order returning * into o;
    return o;
  end if;
  -- "I didn't get it": only once the shop / courier said they handed it over
  if o.handed_over_at is null then raise exception 'RECEIPT_NOT_YET' using errcode = 'P0001'; end if;
  v_msg := coalesce(nullif(trim(p_note), ''), 'العميل بيقول إنه ما استلمش الطلب');
  update public.orders set receipt_disputed_at = now(), receipt_dispute_note = left(v_msg, 500) where id = p_order returning * into o;
  select * into s from public.shops where id = o.shop_id;
  perform public._notify_support(false, 'receipt_disputed', '⚠️ العميل ما استلمش الطلب #' || o.order_number,
    s.name || ' — ' || v_msg, p_order, 'critical', jsonb_build_object('title_en', 'Customer did not receive order #' || o.order_number));
  perform public._notify_admins('receipt_disputed', '⚠️ العميل ما استلمش الطلب #' || o.order_number, s.name || ' — ' || v_msg,
    jsonb_build_object('order_id', p_order));
  perform public._notify(public.shop_owner(o.shop_id), 'receipt_disputed', 'العميل بيقول إنه ما استلمش الطلب #' || o.order_number,
    v_msg, p_order, 'critical', jsonb_build_object('title_en', 'Customer says order #' || o.order_number || ' was not received'));
  if o.courier_id is not null then
    perform public._notify(o.courier_id, 'receipt_disputed', 'العميل بيقول إنه ما استلمش الطلب #' || o.order_number,
      v_msg, p_order, 'critical', jsonb_build_object('title_en', 'Customer says order #' || o.order_number || ' was not received'));
  end if;
  perform public._order_activity(p_order, 'receipt_disputed', 'customer', jsonb_build_object('note', v_msg));
  return o;
end $$;
grant execute on function public.customer_confirm_receipt(uuid, boolean, text) to authenticated;

-- admin settles a disputed / stuck order as delivered
create or replace function public.admin_complete_order(p_order uuid, p_note text default null)
returns public.orders language plpgsql security definer set search_path = public as $$
declare o public.orders;
begin
  if not public.is_admin() then raise exception 'FORBIDDEN' using errcode = '42501'; end if;
  o := public._change_order_status(p_order, 'COMPLETED', 'admin', coalesce(nullif(trim(p_note), ''), 'الإدارة أكدت التسليم'));
  update public.orders set receipt_confirmed_by = 'admin', delivered_at = coalesce(delivered_at, now()) where id = p_order returning * into o;
  return o;
end $$;
grant execute on function public.admin_complete_order(uuid, text) to authenticated;

-- no answer from the customer -> completed automatically (not when they said "not received")
create or replace function public.process_receipt_autoconfirm()
returns int language plpgsql security definer set search_path = public as $$
declare r record; n int := 0; v_min numeric := public.setting_num('orders', 'auto_confirm_minutes', 120);
begin
  for r in select id from public.orders
            where status in ('READY','OUT_FOR_DELIVERY') and handed_over_at is not null and receipt_disputed_at is null
              and handed_over_at < now() - make_interval(mins => v_min::int)
            for update skip locked loop
    perform public._change_order_status(r.id, 'COMPLETED', 'system', 'تأكيد تلقائي: العميل ما ردش بعد التسليم');
    update public.orders set receipt_confirmed_by = 'auto', delivered_at = coalesce(delivered_at, handed_over_at) where id = r.id;
    n := n + 1;
  end loop;
  return n;
end $$;
revoke all on function public.process_receipt_autoconfirm() from public, anon, authenticated;

do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule('souq-receipt-autoconfirm', '*/5 * * * *', 'select public.process_receipt_autoconfirm()');
  end if;
end $$;
