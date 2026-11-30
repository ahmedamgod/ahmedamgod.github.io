-- =====================================================================
-- Migration 5: Row Level Security, function grants, storage, realtime,
--              background scheduling (pg_cron)
-- =====================================================================

-- ---------------------------------------------------------------- extra helpers
create or replace function public.can_view_order(p_order uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.orders o
     where o.id = p_order
       and (o.customer_id = auth.uid() or public.owns_shop(o.shop_id) or public.is_support()))
$$;

create or replace function public.check_coupon(p_shop uuid, p_code text, p_subtotal numeric)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare c public.coupons; v_discount numeric;
begin
  perform public._require_user();
  select * into c from public.coupons
   where code = upper(trim(p_code)) and is_active and (shop_id = p_shop or shop_id is null)
     and starts_at <= now() and (ends_at is null or ends_at > now())
     and (usage_limit is null or used_count < usage_limit)
   order by shop_id nulls last limit 1;
  if not found then return jsonb_build_object('valid', false, 'error', 'COUPON_INVALID'); end if;
  if p_subtotal < c.min_order then return jsonb_build_object('valid', false, 'error', 'COUPON_MIN_ORDER', 'min_order', c.min_order); end if;
  v_discount := case c.discount_type when 'percent' then round(p_subtotal * c.value / 100, 2) else c.value end;
  if c.max_discount is not null then v_discount := least(v_discount, c.max_discount); end if;
  return jsonb_build_object('valid', true, 'discount', least(v_discount, p_subtotal), 'title', c.title, 'code', c.code);
end $$;

-- merchants cannot approve themselves
create or replace function public.tg_guard_merchant()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if public.is_admin() or auth.uid() is null or public._internal() then return new; end if;
  if new.status is distinct from old.status or new.approved_at is distinct from old.approved_at
     or new.approved_by is distinct from old.approved_by or new.user_id is distinct from old.user_id then
    raise exception 'FORBIDDEN_FIELD:merchant_status' using errcode = '42501';
  end if;
  return new;
end $$;
create trigger merchants_guard before update on public.merchants
  for each row execute function public.tg_guard_merchant();

-- ---------------------------------------------------------------- enable RLS everywhere
do $$
declare t text;
begin
  foreach t in array array[
    'cities','neighborhoods','profiles','user_roles','categories','merchants','shops','products','product_images',
    'inventory','subscription_plans','subscriptions','coupons','orders','order_items','order_status_history',
    'order_activity','support_employees','order_escalations','employee_assignments','call_attempts','follow_up_notes',
    'payments','commissions','reviews','favorites','notifications','push_tokens','advertisements','support_tickets',
    'app_settings','audit_logs']
  loop
    execute format('alter table public.%I enable row level security', t);
  end loop;
end $$;

-- ---------------------------------------------------------------- reference data (public read, admin write)
create policy cities_read on public.cities for select using (is_active or public.is_admin());
create policy cities_admin on public.cities for all using (public.is_admin()) with check (public.is_admin());
create policy neighborhoods_read on public.neighborhoods for select using (is_active or public.is_admin());
create policy neighborhoods_admin on public.neighborhoods for all using (public.is_admin()) with check (public.is_admin());
create policy categories_read on public.categories for select using (is_active or public.is_admin());
create policy categories_admin on public.categories for all using (public.is_admin()) with check (public.is_admin());
create policy plans_read on public.subscription_plans for select using (is_active or public.is_admin());
create policy plans_admin on public.subscription_plans for all using (public.is_admin()) with check (public.is_admin());
create policy settings_read on public.app_settings for select using (true);   -- never store secrets here
create policy ads_read on public.advertisements for select
  using ((is_active and starts_at <= now() and (ends_at is null or ends_at > now())) or public.is_admin());
create policy ads_admin on public.advertisements for all using (public.is_admin()) with check (public.is_admin());

-- ---------------------------------------------------------------- users
create policy profiles_self_read on public.profiles for select using (id = auth.uid() or public.is_admin());
create policy profiles_self_update on public.profiles for update
  using (id = auth.uid() or public.is_admin()) with check (id = auth.uid() or public.is_admin());
create policy roles_self_read on public.user_roles for select using (user_id = auth.uid() or public.is_admin());

-- ---------------------------------------------------------------- merchants & shops
create policy merchants_read on public.merchants for select
  using (user_id = auth.uid() or public.is_admin() or public.is_support());
create policy merchants_update on public.merchants for update
  using (user_id = auth.uid() or public.is_admin()) with check (user_id = auth.uid() or public.is_admin());

create policy shops_read on public.shops for select
  using (status = 'approved' or public.owns_shop(id) or public.is_admin() or public.is_support());
create policy shops_update on public.shops for update
  using (public.owns_shop(id) or public.is_admin()) with check (public.owns_shop(id) or public.is_admin());
create policy shops_delete on public.shops for delete using (public.is_admin());

create policy products_read on public.products for select
  using ((not is_deleted and exists (select 1 from public.shops s where s.id = shop_id and s.status = 'approved'))
         or public.owns_shop(shop_id) or public.is_admin());
create policy products_insert on public.products for insert
  with check (public.owns_shop(shop_id) or public.is_admin());
create policy products_update on public.products for update
  using (public.owns_shop(shop_id) or public.is_admin()) with check (public.owns_shop(shop_id) or public.is_admin());
create policy products_delete on public.products for delete using (public.owns_shop(shop_id) or public.is_admin());

create policy product_images_read on public.product_images for select using (true);
create policy product_images_write on public.product_images for all
  using (exists (select 1 from public.products p where p.id = product_id and (public.owns_shop(p.shop_id) or public.is_admin())))
  with check (exists (select 1 from public.products p where p.id = product_id and (public.owns_shop(p.shop_id) or public.is_admin())));

create policy inventory_read on public.inventory for select using (true);
create policy inventory_write on public.inventory for update
  using (exists (select 1 from public.products p where p.id = product_id and (public.owns_shop(p.shop_id) or public.is_admin())))
  with check (exists (select 1 from public.products p where p.id = product_id and (public.owns_shop(p.shop_id) or public.is_admin())));

create policy subscriptions_read on public.subscriptions for select using (public.owns_shop(shop_id) or public.is_admin());
create policy subscriptions_admin on public.subscriptions for update using (public.is_admin()) with check (public.is_admin());

create policy coupons_read on public.coupons for select
  using ((shop_id is not null and public.owns_shop(shop_id)) or public.is_admin());
create policy coupons_write on public.coupons for all
  using ((shop_id is not null and public.owns_shop(shop_id)) or public.is_admin())
  with check ((shop_id is not null and public.owns_shop(shop_id)) or public.is_admin());

-- ---------------------------------------------------------------- orders (read-only for clients; writes go through RPCs)
create policy orders_read on public.orders for select
  using (customer_id = auth.uid() or public.owns_shop(shop_id) or public.is_support());
create policy order_items_read on public.order_items for select using (public.can_view_order(order_id));
create policy order_history_read on public.order_status_history for select using (public.can_view_order(order_id));
create policy order_activity_read on public.order_activity for select using (public.is_support());
create policy escalations_read on public.order_escalations for select using (public.is_support());
create policy support_employees_read on public.support_employees for select using (user_id = auth.uid() or public.is_support());
create policy assignments_read on public.employee_assignments for select using (public.is_support());
create policy calls_read on public.call_attempts for select using (public.is_support());
create policy notes_read on public.follow_up_notes for select using (public.is_support());

-- ---------------------------------------------------------------- money
create policy payments_read on public.payments for select using ((shop_id is not null and public.owns_shop(shop_id)) or public.is_admin());
create policy commissions_read on public.commissions for select using (public.owns_shop(shop_id) or public.is_admin());
create policy commissions_admin on public.commissions for update using (public.is_admin()) with check (public.is_admin());

-- ---------------------------------------------------------------- engagement
create policy reviews_read on public.reviews for select
  using (not is_hidden or customer_id = auth.uid() or public.owns_shop(shop_id) or public.is_admin());
create policy reviews_admin on public.reviews for update using (public.is_admin()) with check (public.is_admin());
create policy reviews_admin_delete on public.reviews for delete using (public.is_admin() or customer_id = auth.uid());

create policy favorites_own on public.favorites for all
  using (customer_id = auth.uid()) with check (customer_id = auth.uid());

create policy notifications_own_read on public.notifications for select using (user_id = auth.uid());
create policy notifications_own_update on public.notifications for update using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy notifications_own_delete on public.notifications for delete using (user_id = auth.uid());

create policy push_tokens_own on public.push_tokens for all using (user_id = auth.uid()) with check (user_id = auth.uid());

create policy tickets_read on public.support_tickets for select using (user_id = auth.uid() or public.is_support());
create policy tickets_insert on public.support_tickets for insert
  with check (user_id = auth.uid() and status = 'open' and reply is null and assigned_to is null);
create policy tickets_staff_update on public.support_tickets for update using (public.is_support()) with check (public.is_support());

create policy audit_admin_read on public.audit_logs for select using (public.is_admin());

-- ---------------------------------------------------------------- table privileges
-- Explicit grants (projects created with "Grant API access to new tables
-- automatically" turned off don't get them by default). RLS above decides
-- which rows each role can actually see or change.
grant usage on schema public to anon, authenticated, service_role;
grant select, insert, update, delete on all tables in schema public to anon, authenticated;
grant all on all tables in schema public to service_role;
grant usage, select on all sequences in schema public to anon, authenticated, service_role;

-- ---------------------------------------------------------------- function privileges
-- Default deny: nobody can execute anything unless granted below.
revoke execute on all functions in schema public from public, anon, authenticated;
alter default privileges in schema public revoke execute on functions from public, anon, authenticated;

-- helpers used inside RLS policies must be executable by every API role
grant execute on function public.has_role(public.app_role, uuid), public.is_admin(uuid), public.is_support(uuid),
  public.is_supervisor(uuid), public.owns_shop(uuid, uuid), public.my_merchant_id(), public.can_view_order(uuid),
  public.shop_owner(uuid), public.my_roles(), public.server_now(), public.setting(text),
  public.setting_num(text, text, numeric), public.is_open_now(public.shops), public.shop_plan(uuid),
  public.order_transition_allowed(public.order_status, public.order_status, text, public.fulfillment_type),
  public.nearby_shops(double precision, double precision, bigint, bigint, bigint, text, int)
  to anon, authenticated;

-- public API for signed-in users (each function re-checks the caller's role)
grant execute on function
  public.place_order(uuid, jsonb, public.fulfillment_type, uuid, text, double precision, double precision, bigint, text, text),
  public.check_coupon(uuid, text, numeric),
  public.customer_cancel_order(uuid, text),
  public.merchant_respond_order(uuid, boolean, text),
  public.merchant_update_order_status(uuid, public.order_status, text),
  public.merchant_reply_review(uuid, text),
  public.merchant_request_subscription(uuid, bigint, int),
  public.merchant_dashboard(uuid),
  public.merchant_performance(timestamptz),
  public.register_merchant(text, text, text, text, jsonb),
  public.submit_review(uuid, int, text),
  public.mark_notifications_read(bigint[]),
  public.process_order_timers(),            -- idempotent safety net; pg_cron is the primary driver
  public.control_center_queue(text),
  public.control_center_order(uuid),
  public.support_claim_order(uuid, boolean),
  public.support_release_order(uuid),
  public.support_log_call(uuid, text, public.call_outcome, text),
  public.support_add_note(uuid, text),
  public.support_message_customer(uuid, text),
  public.support_remind_merchant(uuid),
  public.support_cancel_order(uuid, text),
  public.employee_performance(timestamptz),
  public.admin_assign_escalation(uuid, uuid),
  public.admin_cancel_order(uuid, text),
  public.admin_dashboard(),
  public.admin_set_shop_status(uuid, public.approval_status, text),
  public.admin_update_shop_monetization(uuid, numeric, timestamptz, boolean),
  public.admin_set_product_sponsored(uuid, boolean, timestamptz),
  public.admin_find_user(text),
  public.admin_set_role(uuid, public.app_role, boolean),
  public.admin_set_suspended(uuid, boolean),
  public.admin_update_employee(uuid, text, boolean, boolean, boolean),
  public.admin_update_setting(text, jsonb),
  public.admin_activate_subscription(uuid, text, text),
  public.admin_settle_commissions(uuid, text, text),
  public.admin_record_payment(text, uuid, numeric, text, text, text)
  to authenticated;

-- service_role (server-side only, never shipped to browsers) may run everything
grant execute on all functions in schema public to service_role;

-- ---------------------------------------------------------------- storage (images)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('media', 'media', true, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

-- files live under "<auth.uid()>/..." so a user can only write inside their own folder
create policy media_public_read on storage.objects for select using (bucket_id = 'media');
create policy media_owner_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'media' and (storage.foldername(name))[1] = auth.uid()::text);
create policy media_owner_update on storage.objects for update to authenticated
  using (bucket_id = 'media' and (storage.foldername(name))[1] = auth.uid()::text);
create policy media_owner_delete on storage.objects for delete to authenticated
  using (bucket_id = 'media' and (storage.foldername(name))[1] = auth.uid()::text);

-- ---------------------------------------------------------------- realtime
alter publication supabase_realtime add table public.orders, public.notifications, public.order_escalations;

-- ---------------------------------------------------------------- background jobs
-- pg_cron drives the escalation engine every 5 seconds on the database server,
-- independent of any open browser.
do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron;
    execute $q$ select cron.schedule('souq-order-timers', '5 seconds', 'select public.process_order_timers()') $q$;
    execute $q$ select cron.schedule('souq-housekeeping', '*/5 * * * *', 'select public.process_housekeeping()') $q$;
  else
    raise notice 'pg_cron not available: schedule public.process_order_timers() externally (see docs/DEPLOYMENT.md)';
  end if;
end $$;
