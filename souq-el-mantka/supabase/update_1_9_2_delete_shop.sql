-- SOUQ EL MANTKA – update 1.9.2: admins can delete shops that have no orders.
-- Safe to run more than once.

-- =====================================================================
-- Migration 8: admins can delete a shop that has NO orders.
-- Shops with orders keep their history (sales, commissions, follow-up
-- records) and can only be suspended.
-- =====================================================================
create or replace function public.admin_delete_shop(p_shop uuid, p_confirm_name text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_admin uuid := public._require_admin();
  s public.shops; m public.merchants; v_orders int; v_other_shops int; v_removed_merchant boolean := false;
begin
  select * into s from public.shops where id = p_shop for update;
  if not found then raise exception 'SHOP_NOT_FOUND' using errcode = 'P0002'; end if;
  if trim(coalesce(p_confirm_name, '')) <> trim(s.name) then raise exception 'CONFIRM_NAME_MISMATCH'; end if;
  select count(*) into v_orders from public.orders where shop_id = p_shop;
  if v_orders > 0 then raise exception 'SHOP_HAS_ORDERS:%', v_orders; end if;

  select * into m from public.merchants where id = s.merchant_id;
  select count(*) into v_other_shops from public.shops where merchant_id = s.merchant_id and id <> p_shop;

  perform public._audit('delete_shop', 'shop', p_shop::text,
    jsonb_build_object('name', s.name, 'merchant_id', s.merchant_id, 'owner_user_id', m.user_id, 'shop', to_jsonb(s)));

  -- products, sections, options, posts, coupons, subscriptions, reviews, favorites cascade with the shop
  delete from public.shops where id = p_shop;

  -- a merchant with no shop left goes back to being a normal customer (can register again)
  if v_other_shops = 0 then
    delete from public.merchants where id = m.id;
    delete from public.user_roles where user_id = m.user_id and role = 'merchant';
    v_removed_merchant := true;
  end if;

  if m.user_id <> v_admin then
    perform public._notify(m.user_id, 'shop_deleted', 'تم حذف المحل "' || s.name || '" من سوق المنطقة',
      'لو عندك استفسار تواصل مع الدعم.', null, 'high', jsonb_build_object('title_en', 'Your shop "' || s.name || '" was removed'));
  end if;
  return jsonb_build_object('deleted', true, 'merchant_removed', v_removed_merchant);
end $$;

revoke execute on function public.admin_delete_shop(uuid, text) from public, anon;
grant execute on function public.admin_delete_shop(uuid, text) to authenticated, service_role;
