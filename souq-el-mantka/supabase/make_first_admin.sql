-- SOUQ EL MANTKA – make the FIRST registered account the super admin.
-- Safe: only works while there is exactly ONE account in the app.
-- (Later admins are added from Admin → Users, or with
--  select public.bootstrap_super_admin('2010XXXXXXXX');)
do $$
declare n int; v uuid;
begin
  select count(*) into n from public.profiles;
  if n = 0 then raise exception 'لسه مفيش أي حساب — سجّل حساب من التطبيق الأول (No account yet: register in the app first)'; end if;
  if n > 1 then raise exception 'فيه % حسابات — استخدم bootstrap_super_admin(رقم الموبايل) (There are % accounts: use bootstrap_super_admin(phone))', n, n; end if;
  select id into v from public.profiles;
  insert into public.user_roles(user_id, role) values (v, 'super_admin') on conflict do nothing;
  insert into public.audit_logs(action, entity_type, entity_id) values ('bootstrap_super_admin', 'user', v::text);
end $$;
select p.full_name as "الاسم", p.phone as "الموبايل", string_agg(r.role::text, ', ') as "الصلاحيات"
  from public.profiles p join public.user_roles r on r.user_id = p.id group by p.id;
