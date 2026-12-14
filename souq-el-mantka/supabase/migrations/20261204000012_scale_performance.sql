-- =====================================================================
-- Migration 12: performance at scale (found by a load test with 730k orders,
-- 50k customers, 5M notifications).
--  1. RLS: evaluate auth.uid() / is_admin() / is_support() ONCE per query
--     (initplan) instead of once per row, and check shop ownership as a set.
--     Before: admin orders page > 2 min, courier deliveries 0.4 s.
--  2. admin_dashboard: one pass over orders instead of ~12 full scans.
--  3. Retention: notifications older than 90 days are deleted daily.
-- Idempotent.
-- =====================================================================

-- shops owned by the current user, as a set (used by RLS policies)
create or replace function public.my_shop_ids()
returns setof uuid language sql stable security definer set search_path = public as $$
  select s.id from public.shops s join public.merchants m on m.id = s.merchant_id where m.user_id = auth.uid()
$$;
grant execute on function public.my_shop_ids() to anon, authenticated, service_role;

-- rewrite every policy in schema public
do $$
declare p record; q text; c text;
  function_fix constant text[] := array[
    -- auth.uid() -> (select auth.uid())   (skip if already wrapped)
    '(?<!SELECT )auth\.uid\(\)', '(select auth.uid())',
    '(?<!SELECT )(public\.)?is_admin\(\)', '(select public.is_admin())',
    '(?<!SELECT )(public\.)?is_support\(\)', '(select public.is_support())',
    '(public\.)?owns_shop\(([a-z_]+\.)?([a-z_]+)\)', '(\2\3 in (select public.my_shop_ids()))'];
  i int;
begin
  for p in select * from pg_policies where schemaname = 'public' loop
    q := p.qual; c := p.with_check;
    for i in 1 .. array_length(function_fix, 1) by 2 loop
      if q is not null then q := regexp_replace(q, function_fix[i], function_fix[i + 1], 'g'); end if;
      if c is not null then c := regexp_replace(c, function_fix[i], function_fix[i + 1], 'g'); end if;
    end loop;
    if q is distinct from p.qual then execute format('alter policy %I on public.%I using (%s)', p.policyname, p.tablename, q); end if;
    if c is distinct from p.with_check then execute format('alter policy %I on public.%I with check (%s)', p.policyname, p.tablename, c); end if;
  end loop;
end $$;

-- order items / history: staff see everything without a per-row lookup
alter policy order_items_read on public.order_items using ((select public.is_support()) or public.can_view_order(order_id));
alter policy order_history_read on public.order_status_history using ((select public.is_support()) or public.can_view_order(order_id));

create index if not exists orders_created_idx on public.orders (created_at desc);
create index if not exists notifications_created_idx on public.notifications (created_at);

-- ---------------------------------------------------------------- admin dashboard (single pass)
create or replace function public.admin_dashboard()
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v jsonb; o record; v_esc int := public.setting_num('order_timers', 'escalation_seconds', 60)::int;
  v_today timestamptz := date_trunc('day', now() at time zone 'Africa/Cairo') at time zone 'Africa/Cairo';
  v_from date := (now() at time zone 'Africa/Cairo')::date - 13;
begin
  perform public._require_admin();
  select count(*) total,
         count(*) filter (where status = 'PENDING') pending, count(*) filter (where status = 'ESCALATED') escalated,
         count(*) filter (where status = 'CANCELLED') cancelled, count(*) filter (where status = 'REJECTED') rejected,
         count(*) filter (where status = 'COMPLETED') completed,
         coalesce(sum(total) filter (where status = 'COMPLETED'), 0) sales
    into o from public.orders;
  select jsonb_build_object(
    'customers', (select count(*) from public.user_roles where role = 'customer'),
    'merchants', (select count(*) from public.merchants),
    'active_shops', (select count(*) from public.shops where status = 'approved'),
    'pending_shops', (select count(*) from public.shops where status = 'pending'),
    'support_employees', (select count(*) from public.support_employees where is_active),
    'orders_total', o.total,
    'orders_today', (select count(*) from public.orders where created_at > v_today),
    'orders_pending', o.pending,
    'orders_escalated', o.escalated,
    'orders_delayed', (select count(*) from public.orders where status in ('PENDING','ESCALATED') and created_at < now() - make_interval(secs => v_esc)),
    'orders_cancelled', o.cancelled,
    'orders_rejected', o.rejected,
    'orders_completed', o.completed,
    'total_sales', o.sales,
    'sales_30d', (select coalesce(sum(total), 0) from public.orders where status = 'COMPLETED' and created_at > now() - interval '31 days' and completed_at > now() - interval '30 days'),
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
    'daily', (select coalesce(jsonb_agg(jsonb_build_object('day', g.day, 'orders', coalesce(d.cnt, 0), 'sales', coalesce(d.sales, 0), 'escalated', coalesce(d.esc, 0)) order by g.day), '[]')
                from generate_series(v_from, v_from + 13, interval '1 day') g(day)
                left join (select (created_at at time zone 'Africa/Cairo')::date as day, count(*) cnt,
                                  coalesce(sum(total) filter (where status = 'COMPLETED'), 0) sales, count(escalated_at) esc
                             from public.orders where created_at >= v_from::timestamp at time zone 'Africa/Cairo'
                            group by 1) d on d.day = g.day::date),
    'by_status', (select coalesce(jsonb_object_agg(status, c), '{}') from (select status, count(*) c from public.orders group by status) s),
    'by_category', (select coalesce(jsonb_agg(jsonb_build_object('name', c.name_ar, 'name_en', c.name_en, 'shops', x.n) order by x.n desc), '[]')
                      from (select category_id, count(*) n from public.shops where status = 'approved' group by category_id) x
                      join public.categories c on c.id = x.category_id))
  into v;
  return v;
end $$;

-- ---------------------------------------------------------------- retention
create or replace function public.process_retention()
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_n int;
begin
  delete from public.notifications where created_at < now() - interval '90 days';
  get diagnostics v_n = row_count;
  return jsonb_build_object('notifications_deleted', v_n);
end $$;
revoke all on function public.process_retention() from public, anon, authenticated;

do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule('souq-retention', '17 1 * * *', 'select public.process_retention()');  -- 03:17 Cairo
  end if;
end $$;
