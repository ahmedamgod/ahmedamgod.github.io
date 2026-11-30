-- =====================================================================
-- Migration 4: Order Control Center (follow-up), merchant + admin APIs,
--              performance scoring and reports
-- =====================================================================

-- ---------------------------------------------------------------- control center queue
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
         (select string_agg(oi.quantity || '× ' || oi.product_name, '، ' order by oi.id) from public.order_items oi where oi.order_id = o.id),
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

create or replace function public.control_center_order(p_order uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v jsonb;
begin
  perform public._require_support();
  select jsonb_build_object(
    'order', to_jsonb(o),
    'shop', jsonb_build_object('id', s.id, 'name', s.name, 'phone', s.phone, 'whatsapp', s.whatsapp, 'address', s.address,
                               'owner_name', m.owner_name, 'owner_phone', m.phone, 'is_open', s.is_open, 'open_now', public.is_open_now(s)),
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

-- ---------------------------------------------------------------- assignment & locking
-- Only one employee can hold an escalated order at a time. The lock is a row
-- lock + an expiring assignment; an expired lock is released automatically.
create or replace function public.support_claim_order(p_order uuid, p_force boolean default false)
returns public.order_escalations language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := public._require_support();
  v_minutes int := public.setting_num('order_timers', 'lock_minutes', 10)::int;
  e public.order_escalations; v_holder text;
begin
  select * into e from public.order_escalations where order_id = p_order for update;
  if not found then raise exception 'ESCALATION_NOT_FOUND' using errcode = 'P0002'; end if;
  if e.status = 'resolved' then raise exception 'ESCALATION_ALREADY_RESOLVED'; end if;

  if e.assigned_to is not null and e.assigned_to <> v_uid and e.lock_expires_at > now() then
    if not (p_force and public.is_supervisor(v_uid)) then
      select full_name into v_holder from public.profiles where id = e.assigned_to;
      raise exception 'ORDER_LOCKED_BY:%', coalesce(v_holder, '?') using errcode = '55P03';
    end if;
  end if;

  if e.assigned_to is distinct from v_uid then
    update public.employee_assignments set released_at = now(),
           release_reason = case when p_force then 'taken_over_by_supervisor' else 'reassigned' end
     where escalation_id = e.id and released_at is null;
    insert into public.employee_assignments(escalation_id, order_id, employee_id, assigned_by)
    values (e.id, p_order, v_uid, v_uid);
    perform public._order_activity(p_order, 'employee_claimed', 'support',
      jsonb_build_object('employee_id', v_uid, 'forced', p_force));
  end if;

  update public.order_escalations set assigned_to = v_uid, assigned_at = coalesce(case when assigned_to = v_uid then assigned_at end, now()),
         status = 'in_progress', lock_expires_at = now() + make_interval(mins => v_minutes)
   where id = e.id returning * into e;
  return e;
end $$;

create or replace function public.support_release_order(p_order uuid)
returns void language plpgsql security definer set search_path = public as $$
declare v_uid uuid := public._require_support(); e public.order_escalations;
begin
  select * into e from public.order_escalations where order_id = p_order for update;
  if not found then raise exception 'ESCALATION_NOT_FOUND' using errcode = 'P0002'; end if;
  if e.assigned_to is distinct from v_uid and not public.is_supervisor(v_uid) then raise exception 'NOT_ASSIGNED_TO_YOU'; end if;
  update public.order_escalations set assigned_to = null, lock_expires_at = null,
         status = case when status = 'resolved' then status else 'open' end where id = e.id;
  update public.employee_assignments set released_at = now(), release_reason = 'released'
   where escalation_id = e.id and released_at is null;
  perform public._order_activity(p_order, 'employee_released', 'support', jsonb_build_object('employee_id', v_uid));
end $$;

create or replace function public.admin_assign_escalation(p_order uuid, p_employee uuid)
returns public.order_escalations language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := public._require_user();
  v_minutes int := public.setting_num('order_timers', 'lock_minutes', 10)::int;
  e public.order_escalations; o public.orders;
begin
  if not public.is_supervisor(v_uid) then raise exception 'FORBIDDEN_SUPERVISOR_ONLY' using errcode = '42501'; end if;
  if not public.is_support(p_employee) then raise exception 'TARGET_NOT_SUPPORT_EMPLOYEE'; end if;
  select * into e from public.order_escalations where order_id = p_order for update;
  if not found then raise exception 'ESCALATION_NOT_FOUND' using errcode = 'P0002'; end if;
  if e.status = 'resolved' then raise exception 'ESCALATION_ALREADY_RESOLVED'; end if;
  update public.employee_assignments set released_at = now(), release_reason = 'reassigned_by_admin'
   where escalation_id = e.id and released_at is null;
  insert into public.employee_assignments(escalation_id, order_id, employee_id, assigned_by) values (e.id, p_order, p_employee, v_uid);
  update public.order_escalations set assigned_to = p_employee, assigned_at = now(), status = 'in_progress',
         lock_expires_at = now() + make_interval(mins => v_minutes) where id = e.id returning * into e;
  select * into o from public.orders where id = p_order;
  perform public._notify(p_employee, 'escalation_assigned', 'تم تكليفك بالطلب #' || o.order_number,
    'من فضلك تواصل مع المحل فوراً', p_order, 'critical', jsonb_build_object('title_en', 'Order #' || o.order_number || ' assigned to you'));
  perform public._order_activity(p_order, 'employee_assigned', 'admin', jsonb_build_object('employee_id', p_employee));
  perform public._audit('assign_escalation', 'order', p_order::text, jsonb_build_object('employee_id', p_employee));
  return e;
end $$;

-- the caller must currently hold the order (or be a supervisor/admin)
create or replace function public._require_holder(p_order uuid)
returns public.order_escalations language plpgsql security definer set search_path = public as $$
declare v_uid uuid := public._require_support(); e public.order_escalations;
begin
  select * into e from public.order_escalations where order_id = p_order for update;
  if not found then raise exception 'ESCALATION_NOT_FOUND' using errcode = 'P0002'; end if;
  if (e.assigned_to is distinct from v_uid or e.lock_expires_at < now()) and not public.is_supervisor(v_uid) then
    raise exception 'CLAIM_ORDER_FIRST' using errcode = '55P03';
  end if;
  return e;
end $$;

-- record a call attempt. The phone number is resolved on the server, the
-- timestamp is the server time, and the outcome is what the employee reports.
-- Pressing "call" in the UI never creates a record by itself.
create or replace function public.support_log_call(
  p_order uuid, p_target text, p_outcome public.call_outcome, p_notes text default null)
returns public.call_attempts language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := public._require_support();
  v_minutes int := public.setting_num('order_timers', 'lock_minutes', 10)::int;
  e public.order_escalations; o public.orders; v_phone text; c public.call_attempts;
begin
  e := public._require_holder(p_order);
  select * into o from public.orders where id = p_order;
  if p_target = 'merchant' then
    if p_outcome::text not like 'merchant_%' then raise exception 'OUTCOME_TARGET_MISMATCH'; end if;
    select phone into v_phone from public.shops where id = o.shop_id;
  elsif p_target = 'customer' then
    if p_outcome::text not like 'customer_%' then raise exception 'OUTCOME_TARGET_MISMATCH'; end if;
    v_phone := o.customer_phone;
  else
    raise exception 'INVALID_TARGET';
  end if;

  insert into public.call_attempts(order_id, escalation_id, employee_id, target, phone_number, outcome, notes)
  values (p_order, e.id, v_uid, p_target, v_phone, p_outcome, nullif(trim(p_notes), ''))
  returning * into c;

  update public.order_escalations set first_contact_at = coalesce(first_contact_at, now()),
         lock_expires_at = case when status <> 'resolved' then now() + make_interval(mins => v_minutes) end
   where id = e.id;
  perform public._order_activity(p_order, 'call_logged', 'support',
    jsonb_build_object('target', p_target, 'outcome', p_outcome, 'call_id', c.id));

  -- a verbal confirmation is NOT an acceptance: ask the merchant to confirm in the app
  if p_outcome in ('merchant_confirmed', 'merchant_answered', 'merchant_needs_more_time') and o.status in ('PENDING','ESCALATED') then
    perform public._notify(public.shop_owner(o.shop_id), 'confirm_in_app',
      'من فضلك أكّد الطلب #' || o.order_number || ' من لوحة التحكم',
      'فريق المتابعة كلمك بخصوص الطلب. القبول أو الرفض لازم يكون منك من التطبيق.', p_order, 'critical',
      jsonb_build_object('title_en', 'Please confirm order #' || o.order_number || ' in the app'));
  end if;
  return c;
end $$;

create or replace function public.support_add_note(p_order uuid, p_note text)
returns public.follow_up_notes language plpgsql security definer set search_path = public as $$
declare v_uid uuid := public._require_support(); n public.follow_up_notes;
begin
  if not exists (select 1 from public.orders where id = p_order) then raise exception 'ORDER_NOT_FOUND' using errcode = 'P0002'; end if;
  insert into public.follow_up_notes(order_id, employee_id, note) values (p_order, v_uid, trim(p_note)) returning * into n;
  perform public._order_activity(p_order, 'note_added', 'support', jsonb_build_object('note_id', n.id));
  return n;
end $$;

create or replace function public.support_message_customer(p_order uuid, p_message text)
returns void language plpgsql security definer set search_path = public as $$
declare v_uid uuid := public._require_support(); o public.orders;
begin
  perform public._require_holder(p_order);
  select * into o from public.orders where id = p_order;
  if coalesce(trim(p_message), '') = '' then raise exception 'MESSAGE_REQUIRED'; end if;
  perform public._notify(o.customer_id, 'support_message', 'رسالة من فريق المتابعة بخصوص طلب #' || o.order_number,
    trim(p_message), p_order, 'high', jsonb_build_object('title_en', 'Message from support about order #' || o.order_number));
  update public.orders set customer_delay_notified_at = now() where id = p_order;
  perform public._order_activity(p_order, 'customer_messaged', 'support', jsonb_build_object('message', trim(p_message)));
end $$;

create or replace function public.support_remind_merchant(p_order uuid)
returns void language plpgsql security definer set search_path = public as $$
declare o public.orders;
begin
  perform public._require_holder(p_order);
  select * into o from public.orders where id = p_order;
  if o.status not in ('PENDING','ESCALATED') then raise exception 'ORDER_NOT_WAITING'; end if;
  perform public._notify(public.shop_owner(o.shop_id), 'order_reminder', 'تذكير من فريق المتابعة: الطلب #' || o.order_number,
    'العميل مستني. من فضلك اقبل أو ارفض الطلب حالاً.', p_order, 'critical',
    jsonb_build_object('title_en', 'Support reminder: order #' || o.order_number));
  perform public._order_activity(p_order, 'merchant_reminded_by_support', 'support', '{}');
end $$;

-- support can cancel only at the CUSTOMER's explicit request, never accept or reject
create or replace function public.support_cancel_order(p_order uuid, p_reason text)
returns public.orders language plpgsql security definer set search_path = public as $$
declare v_uid uuid := public._require_support();
begin
  perform public._require_holder(p_order);
  if not public.is_admin(v_uid) and not exists (
      select 1 from public.support_employees where user_id = v_uid and can_cancel_on_customer_request) then
    raise exception 'FORBIDDEN_CANCEL_PERMISSION' using errcode = '42501';
  end if;
  if coalesce(trim(p_reason), '') = '' then raise exception 'CANCEL_REASON_REQUIRED'; end if;
  if not exists (select 1 from public.call_attempts where order_id = p_order and outcome = 'customer_requested_cancel') then
    raise exception 'CUSTOMER_CANCEL_REQUEST_NOT_RECORDED';
  end if;
  return public._change_order_status(p_order, 'CANCELLED', 'support', 'بناءً على طلب العميل: ' || trim(p_reason));
end $$;

create or replace function public.admin_cancel_order(p_order uuid, p_reason text)
returns public.orders language plpgsql security definer set search_path = public as $$
declare o public.orders;
begin
  perform public._require_admin();
  if coalesce(trim(p_reason), '') = '' then raise exception 'CANCEL_REASON_REQUIRED'; end if;
  o := public._change_order_status(p_order, 'CANCELLED', 'admin', trim(p_reason));
  perform public._audit('cancel_order', 'order', p_order::text, jsonb_build_object('reason', p_reason));
  return o;
end $$;

-- ---------------------------------------------------------------- merchant onboarding
create or replace function public.register_merchant(
  p_owner_name text, p_owner_phone text, p_commercial_register text, p_tax_card text, p_shop jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_uid uuid := public._require_user(); v_mid uuid; v_sid uuid;
begin
  if exists (select 1 from public.merchants where user_id = v_uid) then raise exception 'ALREADY_MERCHANT'; end if;
  if coalesce(trim(p_owner_name), '') = '' then raise exception 'OWNER_NAME_REQUIRED'; end if;
  insert into public.merchants(user_id, owner_name, phone, commercial_register, tax_card)
  values (v_uid, trim(p_owner_name), regexp_replace(p_owner_phone, '[^0-9+]', '', 'g'),
          nullif(trim(p_commercial_register), ''), nullif(trim(p_tax_card), ''))
  returning id into v_mid;
  insert into public.shops(merchant_id, category_id, name, name_en, description, phone, whatsapp,
                           city_id, neighborhood_id, address, lat, lng, working_hours,
                           offers_delivery, offers_pickup, delivery_fee, min_order)
  values (v_mid, (p_shop ->> 'category_id')::bigint, trim(p_shop ->> 'name'), nullif(trim(p_shop ->> 'name_en'), ''),
          nullif(trim(p_shop ->> 'description'), ''),
          regexp_replace(coalesce(p_shop ->> 'phone', p_owner_phone), '[^0-9+]', '', 'g'),
          nullif(regexp_replace(coalesce(p_shop ->> 'whatsapp', ''), '[^0-9+]', '', 'g'), ''),
          (p_shop ->> 'city_id')::bigint, nullif(p_shop ->> 'neighborhood_id', '')::bigint, trim(p_shop ->> 'address'),
          nullif(p_shop ->> 'lat', '')::double precision, nullif(p_shop ->> 'lng', '')::double precision,
          coalesce(p_shop -> 'working_hours', '{}'::jsonb),
          coalesce((p_shop ->> 'offers_delivery')::boolean, true), coalesce((p_shop ->> 'offers_pickup')::boolean, true),
          coalesce((p_shop ->> 'delivery_fee')::numeric, 0), coalesce((p_shop ->> 'min_order')::numeric, 0))
  returning id into v_sid;
  insert into public.user_roles(user_id, role) values (v_uid, 'merchant') on conflict do nothing;
  perform public._notify_admins('merchant_registered', 'طلب تسجيل محل جديد: ' || (p_shop ->> 'name'),
    'في انتظار المراجعة والموافقة', jsonb_build_object('shop_id', v_sid, 'title_en', 'New shop registration'));
  return jsonb_build_object('merchant_id', v_mid, 'shop_id', v_sid);
end $$;

create or replace function public.merchant_request_subscription(p_shop uuid, p_plan bigint, p_months int default 1)
returns public.subscriptions language plpgsql security definer set search_path = public as $$
declare v_uid uuid := public._require_user(); v_plan public.subscription_plans; s public.subscriptions;
begin
  if not public.owns_shop(p_shop, v_uid) then raise exception 'SHOP_NOT_FOUND' using errcode = 'P0002'; end if;
  select * into v_plan from public.subscription_plans where id = p_plan and is_active;
  if not found then raise exception 'PLAN_NOT_FOUND'; end if;
  if p_months not between 1 and 12 then raise exception 'INVALID_MONTHS'; end if;
  update public.subscriptions set status = 'cancelled' where shop_id = p_shop and status = 'pending_payment';
  -- no money is charged here: an admin activates it after receiving payment
  insert into public.subscriptions(shop_id, plan_id, status, price, months)
  values (p_shop, p_plan, (case when v_plan.price_monthly = 0 then 'active' else 'pending_payment' end)::public.subscription_status,
          v_plan.price_monthly * p_months, p_months)
  returning * into s;
  if s.status = 'active' then
    update public.subscriptions set starts_at = now(), ends_at = null where id = s.id returning * into s;
  else
    perform public._notify_admins('subscription_requested', 'طلب اشتراك: ' || v_plan.name_ar,
      'المبلغ ' || s.price || ' ج.م — في انتظار التحصيل والتفعيل', jsonb_build_object('subscription_id', s.id, 'title_en', 'Subscription request'));
  end if;
  return s;
end $$;

create or replace function public.merchant_dashboard(p_shop uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_uid uuid := public._require_user(); v jsonb; v_tz text := 'Africa/Cairo';
begin
  if not public.owns_shop(p_shop, v_uid) and not public.is_admin(v_uid) then raise exception 'SHOP_NOT_FOUND' using errcode = 'P0002'; end if;
  select jsonb_build_object(
    'today_orders', count(*) filter (where (o.created_at at time zone v_tz)::date = (now() at time zone v_tz)::date),
    'waiting', count(*) filter (where o.status in ('PENDING','ESCALATED')),
    'in_progress', count(*) filter (where o.status in ('ACCEPTED','PREPARING','READY','OUT_FOR_DELIVERY')),
    'sales_today', coalesce(sum(o.total) filter (where o.status = 'COMPLETED' and (o.completed_at at time zone v_tz)::date = (now() at time zone v_tz)::date), 0),
    'sales_7d', coalesce(sum(o.total) filter (where o.status = 'COMPLETED' and o.completed_at > now() - interval '7 days'), 0),
    'sales_30d', coalesce(sum(o.total) filter (where o.status = 'COMPLETED' and o.completed_at > now() - interval '30 days'), 0),
    'completed_30d', count(*) filter (where o.status = 'COMPLETED' and o.completed_at > now() - interval '30 days'),
    'commission_due', (select coalesce(sum(amount), 0) from public.commissions where shop_id = p_shop and status = 'due'),
    'daily', (select coalesce(jsonb_agg(jsonb_build_object('day', d.day, 'sales', d.sales, 'orders', d.cnt) order by d.day), '[]')
                from (select g.day::date as day,
                             coalesce(sum(x.total) filter (where x.status = 'COMPLETED'), 0) as sales,
                             count(x.id) as cnt
                        from generate_series((now() at time zone v_tz)::date - 13, (now() at time zone v_tz)::date, interval '1 day') g(day)
                        left join public.orders x on x.shop_id = p_shop and (x.created_at at time zone v_tz)::date = g.day::date
                       group by g.day) d),
    'top_products', (select coalesce(jsonb_agg(t), '[]') from (
                        select oi.product_name as name, sum(oi.quantity) as qty, sum(oi.line_total) as revenue
                          from public.order_items oi join public.orders x on x.id = oi.order_id
                         where x.shop_id = p_shop and x.status = 'COMPLETED' and x.completed_at > now() - interval '30 days'
                         group by oi.product_name order by sum(oi.quantity) desc limit 5) t),
    'performance', (select to_jsonb(p) from public.merchant_performance(now() - interval '30 days') p where p.shop_id = p_shop))
  into v
  from public.orders o where o.shop_id = p_shop;
  return v;
end $$;

-- ---------------------------------------------------------------- performance scoring
create or replace function public.merchant_performance(p_from timestamptz default now() - interval '30 days')
returns table (shop_id uuid, shop_name text, shop_phone text, shop_status public.approval_status,
  total_orders int, responded int, accepted int, rejected int, unanswered int, late_responses int,
  avg_response_seconds numeric, acceptance_rate numeric, rejection_rate numeric, score numeric, level text)
language plpgsql stable security definer set search_path = public as $$
declare v_esc int := public.setting_num('order_timers', 'escalation_seconds', 60)::int;
begin
  if not public.is_admin() and public.my_merchant_id() is null and not public.is_support() then
    raise exception 'FORBIDDEN' using errcode = '42501';
  end if;
  return query
  with base as (
    select s.id, s.name, s.phone, s.status as st,
           count(o.id)::int as total,
           count(o.responded_at)::int as resp,
           count(*) filter (where o.accepted_at is not null)::int as acc,
           count(*) filter (where o.status = 'REJECTED')::int as rej,
           -- escalated and never answered by the merchant
           count(*) filter (where o.escalated_at is not null and o.responded_at is null
                              and o.status in ('ESCALATED','CANCELLED'))::int as unans,
           count(*) filter (where o.responded_at - o.created_at > make_interval(secs => v_esc))::int as late,
           avg(extract(epoch from (o.responded_at - o.created_at))) as avg_s
      from public.shops s
      left join public.orders o on o.shop_id = s.id and o.created_at >= p_from
             and not (o.status = 'CANCELLED' and o.cancelled_by_role = 'customer' and o.responded_at is null
                      and o.cancelled_at - o.created_at < make_interval(secs => v_esc))
     where public.is_admin() or public.is_support() or s.merchant_id = public.my_merchant_id()
     group by s.id)
  select b.id, b.name, b.phone, b.st, b.total, b.resp, b.acc, b.rej, b.unans, b.late,
         round(b.avg_s::numeric, 1),
         case when b.resp > 0 then round(100.0 * b.acc / b.resp, 1) end,
         case when b.resp > 0 then round(100.0 * b.rej / b.resp, 1) end,
         case when b.total = 0 then null else round(
           40 * greatest(0, 1 - coalesce(b.avg_s, v_esc * 3) / (v_esc * 3.0))     -- speed
         + 35 * (1 - b.unans::numeric / b.total)                                     -- answered
         + 15 * (1 - b.late::numeric / b.total)                                      -- on time
         + 10 * (case when b.resp > 0 then b.acc::numeric / b.resp else 0 end), 1) end,
         case
           when b.total = 0 then 'new'
           when coalesce(b.avg_s, 1e9) <= v_esc * 0.5 and b.unans::numeric / b.total <= 0.05 and b.late::numeric / b.total <= 0.10 then 'excellent'
           when coalesce(b.avg_s, 1e9) <= v_esc       and b.unans::numeric / b.total <= 0.15 then 'good'
           when coalesce(b.avg_s, 1e9) <= v_esc * 3   and b.unans::numeric / b.total <= 0.30 then 'slow'
           else 'unreliable' end
    from base b
   order by 14 desc nulls last;
end $$;

create or replace function public.employee_performance(p_from timestamptz default now() - interval '30 days')
returns table (employee_id uuid, full_name text, phone text, employee_code text, is_supervisor boolean, is_active boolean,
  orders_handled int, calls int, merchant_calls int, customer_calls int, resolved int,
  avg_first_contact_seconds numeric, notes int)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_supervisor() then raise exception 'FORBIDDEN' using errcode = '42501'; end if;
  return query
  select se.user_id, p.full_name, p.phone, se.employee_code, se.is_supervisor, se.is_active,
         (select count(distinct a.order_id)::int from public.employee_assignments a where a.employee_id = se.user_id and a.assigned_at >= p_from),
         (select count(*)::int from public.call_attempts c where c.employee_id = se.user_id and c.attempted_at >= p_from),
         (select count(*)::int from public.call_attempts c where c.employee_id = se.user_id and c.target = 'merchant' and c.attempted_at >= p_from),
         (select count(*)::int from public.call_attempts c where c.employee_id = se.user_id and c.target = 'customer' and c.attempted_at >= p_from),
         (select count(*)::int from public.order_escalations e
            where e.status = 'resolved' and e.resolved_at >= p_from
              and exists (select 1 from public.employee_assignments a where a.escalation_id = e.id and a.employee_id = se.user_id)),
         (select round(avg(extract(epoch from (c1.first_call - e.escalated_at)))::numeric, 1)
            from public.order_escalations e
            join lateral (select min(c.attempted_at) first_call from public.call_attempts c
                           where c.escalation_id = e.id and c.employee_id = se.user_id) c1 on c1.first_call is not null
           where e.escalated_at >= p_from),
         (select count(*)::int from public.follow_up_notes n where n.employee_id = se.user_id and n.created_at >= p_from)
    from public.support_employees se join public.profiles p on p.id = se.user_id
   order by 9 desc;
end $$;

-- ---------------------------------------------------------------- admin dashboard
create or replace function public.admin_dashboard()
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v jsonb; v_esc int := public.setting_num('order_timers', 'escalation_seconds', 60)::int;
begin
  perform public._require_admin();
  select jsonb_build_object(
    'customers', (select count(*) from public.user_roles where role = 'customer'),
    'merchants', (select count(*) from public.merchants),
    'active_shops', (select count(*) from public.shops where status = 'approved'),
    'pending_shops', (select count(*) from public.shops where status = 'pending'),
    'support_employees', (select count(*) from public.support_employees where is_active),
    'orders_total', (select count(*) from public.orders),
    'orders_today', (select count(*) from public.orders where created_at > date_trunc('day', now() at time zone 'Africa/Cairo') at time zone 'Africa/Cairo'),
    'orders_pending', (select count(*) from public.orders where status = 'PENDING'),
    'orders_escalated', (select count(*) from public.orders where status = 'ESCALATED'),
    'orders_delayed', (select count(*) from public.orders where status in ('PENDING','ESCALATED') and created_at < now() - make_interval(secs => v_esc)),
    'orders_cancelled', (select count(*) from public.orders where status = 'CANCELLED'),
    'orders_rejected', (select count(*) from public.orders where status = 'REJECTED'),
    'orders_completed', (select count(*) from public.orders where status = 'COMPLETED'),
    'total_sales', (select coalesce(sum(total), 0) from public.orders where status = 'COMPLETED'),
    'sales_30d', (select coalesce(sum(total), 0) from public.orders where status = 'COMPLETED' and completed_at > now() - interval '30 days'),
    'subscription_revenue', (select coalesce(sum(amount), 0) from public.payments where kind = 'subscription' and status = 'paid'),
    'commission_earned', (select coalesce(sum(amount), 0) from public.commissions where status <> 'waived'),
    'commission_collected', (select coalesce(sum(amount), 0) from public.commissions where status = 'paid'),
    'commission_due', (select coalesce(sum(amount), 0) from public.commissions where status = 'due'),
    'ads_revenue', (select coalesce(sum(amount), 0) from public.payments where kind in ('advertisement','featured') and status = 'paid'),
    'complaints_open', (select count(*) from public.support_tickets where type = 'complaint' and status in ('open','in_progress')),
    'complaints_total', (select count(*) from public.support_tickets where type = 'complaint'),
    'pending_subscriptions', (select count(*) from public.subscriptions where status = 'pending_payment'),
    'avg_response_seconds_30d', (select round(avg(extract(epoch from (responded_at - created_at)))::numeric, 1)
                                   from public.orders where responded_at is not null and created_at > now() - interval '30 days'),
    'escalation_rate_30d', (select round(100.0 * count(*) filter (where escalated_at is not null) / nullif(count(*), 0), 1)
                              from public.orders where created_at > now() - interval '30 days'),
    'daily', (select coalesce(jsonb_agg(jsonb_build_object('day', d.day, 'orders', d.cnt, 'sales', d.sales, 'escalated', d.esc) order by d.day), '[]')
                from (select g.day::date as day, count(o.id) cnt,
                             coalesce(sum(o.total) filter (where o.status = 'COMPLETED'), 0) sales,
                             count(o.escalated_at) esc
                        from generate_series((now() at time zone 'Africa/Cairo')::date - 13, (now() at time zone 'Africa/Cairo')::date, interval '1 day') g(day)
                        left join public.orders o on (o.created_at at time zone 'Africa/Cairo')::date = g.day::date
                       group by g.day) d),
    'by_status', (select coalesce(jsonb_object_agg(status, c), '{}') from (select status, count(*) c from public.orders group by status) s),
    'by_category', (select coalesce(jsonb_agg(jsonb_build_object('name', c.name_ar, 'name_en', c.name_en, 'shops', x.n) order by x.n desc), '[]')
                      from (select category_id, count(*) n from public.shops where status = 'approved' group by category_id) x
                      join public.categories c on c.id = x.category_id))
  into v;
  return v;
end $$;

-- ---------------------------------------------------------------- admin actions
create or replace function public.admin_set_shop_status(p_shop uuid, p_status public.approval_status, p_reason text default null)
returns public.shops language plpgsql security definer set search_path = public as $$
declare s public.shops;
begin
  perform public._require_admin();
  update public.shops set status = p_status, status_reason = nullif(trim(p_reason), '') where id = p_shop returning * into s;
  if not found then raise exception 'SHOP_NOT_FOUND' using errcode = 'P0002'; end if;
  if p_status = 'approved' then
    update public.merchants set status = 'approved', approved_at = coalesce(approved_at, now()), approved_by = auth.uid()
     where id = s.merchant_id and status <> 'approved';
  end if;
  perform public._notify(public.shop_owner(p_shop), 'shop_status',
    case p_status when 'approved' then 'تمت الموافقة على محلك 🎉' when 'rejected' then 'تم رفض طلب المحل'
                  when 'suspended' then 'تم إيقاف المحل مؤقتاً' else 'تحديث حالة المحل' end,
    coalesce(p_reason, ''), null, 'high', jsonb_build_object('status', p_status, 'title_en', 'Shop status: ' || p_status));
  perform public._audit('set_shop_status', 'shop', p_shop::text, jsonb_build_object('status', p_status, 'reason', p_reason));
  return s;
end $$;

create or replace function public.admin_update_shop_monetization(p_shop uuid, p_commission_rate numeric, p_featured_until timestamptz, p_featured boolean)
returns public.shops language plpgsql security definer set search_path = public as $$
declare s public.shops;
begin
  perform public._require_admin();
  if p_commission_rate is not null and p_commission_rate not between 0 and 1 then raise exception 'INVALID_RATE'; end if;
  update public.shops set commission_rate = p_commission_rate, is_featured = coalesce(p_featured, false),
         featured_until = case when p_featured then p_featured_until end
   where id = p_shop returning * into s;
  perform public._audit('update_shop_monetization', 'shop', p_shop::text,
    jsonb_build_object('commission_rate', p_commission_rate, 'featured', p_featured, 'featured_until', p_featured_until));
  return s;
end $$;

create or replace function public.admin_set_product_sponsored(p_product uuid, p_sponsored boolean, p_until timestamptz default null)
returns public.products language plpgsql security definer set search_path = public as $$
declare p public.products;
begin
  perform public._require_admin();
  update public.products set is_sponsored = p_sponsored, sponsored_until = case when p_sponsored then p_until end
   where id = p_product returning * into p;
  perform public._audit('set_product_sponsored', 'product', p_product::text, jsonb_build_object('sponsored', p_sponsored, 'until', p_until));
  return p;
end $$;

create or replace function public.admin_find_user(p_query text)
returns table (id uuid, full_name text, phone text, email text, is_suspended boolean, roles public.app_role[], created_at timestamptz)
language plpgsql stable security definer set search_path = public as $$
begin
  perform public._require_admin();
  return query
  select p.id, p.full_name, p.phone, p.email, p.is_suspended,
         coalesce((select array_agg(r.role order by r.role) from public.user_roles r where r.user_id = p.id), '{}'),
         p.created_at
    from public.profiles p
   where p_query is null or p_query = '' or p.phone like '%' || regexp_replace(p_query, '[^0-9]', '', 'g') || '%'
         and regexp_replace(p_query, '[^0-9]', '', 'g') <> ''
      or p.full_name ilike '%' || p_query || '%'
   order by p.created_at desc limit 200;
end $$;

create or replace function public.admin_set_role(p_user uuid, p_role public.app_role, p_grant boolean)
returns void language plpgsql security definer set search_path = public as $$
declare v_admin uuid := public._require_admin();
begin
  if p_user = v_admin and p_role = 'super_admin' and not p_grant then raise exception 'CANNOT_REMOVE_OWN_ADMIN'; end if;
  if p_grant then
    insert into public.user_roles(user_id, role, granted_by) values (p_user, p_role, v_admin) on conflict do nothing;
    if p_role = 'support' then
      insert into public.support_employees(user_id, created_by) values (p_user, v_admin)
      on conflict (user_id) do update set is_active = true;
    end if;
  else
    delete from public.user_roles where user_id = p_user and role = p_role;
    if p_role = 'support' then update public.support_employees set is_active = false where user_id = p_user; end if;
  end if;
  perform public._audit(case when p_grant then 'grant_role' else 'revoke_role' end, 'user', p_user::text, jsonb_build_object('role', p_role));
end $$;

create or replace function public.admin_set_suspended(p_user uuid, p_suspended boolean)
returns void language plpgsql security definer set search_path = public as $$
declare v_admin uuid := public._require_admin();
begin
  if p_user = v_admin then raise exception 'CANNOT_SUSPEND_SELF'; end if;
  update public.profiles set is_suspended = p_suspended where id = p_user;
  perform public._audit(case when p_suspended then 'suspend_user' else 'unsuspend_user' end, 'user', p_user::text, '{}');
end $$;

create or replace function public.admin_update_employee(p_user uuid, p_code text, p_supervisor boolean, p_active boolean, p_can_cancel boolean)
returns public.support_employees language plpgsql security definer set search_path = public as $$
declare v_admin uuid := public._require_admin(); e public.support_employees;
begin
  insert into public.user_roles(user_id, role, granted_by) values (p_user, 'support', v_admin) on conflict do nothing;
  insert into public.support_employees(user_id, employee_code, is_supervisor, is_active, can_cancel_on_customer_request, created_by)
  values (p_user, nullif(trim(p_code), ''), p_supervisor, p_active, p_can_cancel, v_admin)
  on conflict (user_id) do update set employee_code = excluded.employee_code, is_supervisor = excluded.is_supervisor,
     is_active = excluded.is_active, can_cancel_on_customer_request = excluded.can_cancel_on_customer_request
  returning * into e;
  perform public._audit('update_employee', 'support_employee', p_user::text, to_jsonb(e));
  return e;
end $$;

create or replace function public.admin_update_setting(p_key text, p_value jsonb)
returns public.app_settings language plpgsql security definer set search_path = public as $$
declare v_admin uuid := public._require_admin(); s public.app_settings; v_old jsonb;
begin
  if p_key = 'order_timers' then
    if (p_value ->> 'reminder_seconds')::int < 10
       or (p_value ->> 'escalation_seconds')::int <= (p_value ->> 'reminder_seconds')::int
       or (p_value ->> 'supervisor_seconds')::int <= (p_value ->> 'escalation_seconds')::int
       or coalesce((p_value ->> 'lock_minutes')::int, 10) not between 1 and 120 then
      raise exception 'INVALID_TIMERS: reminder >= 10s and reminder < escalation < supervisor';
    end if;
  elsif p_key = 'commission' then
    if (p_value ->> 'default_rate')::numeric not between 0 and 1 then raise exception 'INVALID_RATE'; end if;
  end if;
  select value into v_old from public.app_settings where key = p_key;
  insert into public.app_settings(key, value, updated_by) values (p_key, p_value, v_admin)
  on conflict (key) do update set value = excluded.value, updated_by = v_admin
  returning * into s;
  perform public._audit('update_setting', 'app_settings', p_key, jsonb_build_object('old', v_old, 'new', p_value));
  return s;
end $$;

create or replace function public.admin_activate_subscription(p_subscription uuid, p_method text, p_reference text default null)
returns public.subscriptions language plpgsql security definer set search_path = public as $$
declare v_admin uuid := public._require_admin(); s public.subscriptions; v_start timestamptz;
begin
  select * into s from public.subscriptions where id = p_subscription for update;
  if not found then raise exception 'SUBSCRIPTION_NOT_FOUND' using errcode = 'P0002'; end if;
  if s.status = 'active' then raise exception 'ALREADY_ACTIVE'; end if;
  -- extend after the current active subscription, if any
  select greatest(now(), coalesce(max(ends_at), now())) into v_start from public.subscriptions
   where shop_id = s.shop_id and status = 'active';
  update public.subscriptions set status = 'active', starts_at = v_start,
         ends_at = v_start + make_interval(months => s.months), activated_by = v_admin
   where id = s.id returning * into s;
  insert into public.payments(kind, shop_id, subscription_id, amount, method, status, reference, recorded_by)
  values ('subscription', s.shop_id, s.id, s.price, p_method, 'paid', nullif(trim(p_reference), ''), v_admin);
  perform public._notify(public.shop_owner(s.shop_id), 'subscription_active', 'تم تفعيل اشتراكك',
    'ساري حتى ' || to_char(s.ends_at at time zone 'Africa/Cairo', 'YYYY-MM-DD'), null, 'normal', jsonb_build_object('title_en', 'Subscription activated'));
  perform public._audit('activate_subscription', 'subscription', s.id::text, jsonb_build_object('method', p_method, 'reference', p_reference, 'amount', s.price));
  return s;
end $$;

create or replace function public.admin_settle_commissions(p_shop uuid, p_method text, p_reference text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_admin uuid := public._require_admin(); v_total numeric; v_pay uuid; v_n int;
begin
  select coalesce(sum(amount), 0), count(*) into v_total, v_n from public.commissions where shop_id = p_shop and status = 'due';
  if v_n = 0 then raise exception 'NOTHING_DUE'; end if;
  insert into public.payments(kind, shop_id, amount, method, status, reference, recorded_by)
  values ('commission', p_shop, v_total, p_method, 'paid', nullif(trim(p_reference), ''), v_admin) returning id into v_pay;
  update public.commissions set status = 'paid', payment_id = v_pay where shop_id = p_shop and status = 'due';
  perform public._audit('settle_commissions', 'shop', p_shop::text, jsonb_build_object('amount', v_total, 'count', v_n, 'payment_id', v_pay));
  return jsonb_build_object('amount', v_total, 'count', v_n, 'payment_id', v_pay);
end $$;

create or replace function public.admin_record_payment(p_kind text, p_shop uuid, p_amount numeric, p_method text, p_reference text, p_notes text)
returns public.payments language plpgsql security definer set search_path = public as $$
declare v_admin uuid := public._require_admin(); p public.payments;
begin
  if p_kind not in ('advertisement', 'featured') then raise exception 'INVALID_KIND'; end if;
  insert into public.payments(kind, shop_id, amount, method, status, reference, notes, recorded_by)
  values (p_kind, p_shop, p_amount, p_method, 'paid', nullif(trim(p_reference), ''), nullif(trim(p_notes), ''), v_admin)
  returning * into p;
  perform public._audit('record_payment', 'payment', p.id::text, to_jsonb(p));
  return p;
end $$;

-- run ONCE from the SQL editor (service role) to create the first super admin
create or replace function public.bootstrap_super_admin(p_phone text)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_id uuid;
begin
  select id into v_id from public.profiles where phone = regexp_replace(p_phone, '[^0-9+]', '', 'g');
  if v_id is null then raise exception 'USER_WITH_PHONE_NOT_FOUND (register in the app first)'; end if;
  insert into public.user_roles(user_id, role) values (v_id, 'super_admin') on conflict do nothing;
  insert into public.audit_logs(actor_id, action, entity_type, entity_id) values (null, 'bootstrap_super_admin', 'user', v_id::text);
  return v_id;
end $$;
