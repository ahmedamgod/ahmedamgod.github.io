-- Admin "act as the shop": the super admin can run the merchant actions
-- (accept / reject / move orders, reply to reviews, request a plan) for any
-- shop, to fix problems on the owner's behalf. Tables already allow is_admin()
-- in their RLS policies; only these RPCs checked shop ownership alone.
-- Idempotent: rewrites each function's ownership check once.
do $$
declare
  f record; def text; fixed text;
begin
  for f in
    select p.oid, p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'public'
       and p.proname in ('merchant_respond_order', 'merchant_update_order_status', 'merchant_reply_review', 'merchant_request_subscription')
  loop
    def := pg_get_functiondef(f.oid);
    fixed := regexp_replace(def,
      'not public\.owns_shop\(([a-z_.]+), v_uid\)',
      'not (public.owns_shop(\1, v_uid) or public.is_admin(v_uid))', 'g');
    if fixed = def then
      if position('public.is_admin(v_uid)' in def) = 0 then
        raise exception 'admin_act_as_merchant: ownership check not found in %', f.proname;
      end if;
      continue; -- already applied
    end if;
    execute fixed;
  end loop;
end $$;
