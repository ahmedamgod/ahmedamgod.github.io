\set ON_ERROR_STOP 1
\set ADMIN  '''aaaaaaaa-0000-0000-0000-000000000001'''
\set MERCH  '''aaaaaaaa-0000-0000-0000-000000000002'''
\set MERCH2 '''aaaaaaaa-0000-0000-0000-000000000007'''
create or replace function pg_temp.login(p uuid) returns void language plpgsql as $$
begin perform set_config('request.jwt.claims', json_build_object('sub', p, 'role', 'authenticated')::text, false); perform set_config('role', 'authenticated', false); end $$;
create or replace function pg_temp.logout() returns void language plpgsql as $$
begin perform set_config('role', 'postgres', false); perform set_config('request.jwt.claims', '', false); end $$;
create or replace function pg_temp.expect_error(p_sql text, p_like text) returns void language plpgsql as $$
begin begin execute p_sql; exception when others then
  if sqlerrm not like p_like then raise exception 'expected "%" got "%"', p_like, sqlerrm; end if; return; end;
  raise exception 'expected error like "%" but succeeded: %', p_like, p_sql; end $$;
create or replace function pg_temp.check(p_ok boolean, p_msg text) returns void language plpgsql as $$
begin if not coalesce(p_ok, false) then raise exception 'ASSERTION FAILED: %', p_msg; end if; raise notice 'ok - %', p_msg; end $$;

select id as shop_with_orders from shops where name = 'سوبر ماركت الخير' \gset
\set CUST2 '''aaaaaaaa-0000-0000-0000-000000000004'''

select pg_temp.login(:MERCH);
select pg_temp.expect_error('select public.delete_my_account()', '%MERCHANT_CONTACT_ADMIN%');
select pg_temp.logout();
select pg_temp.login(:ADMIN);
select pg_temp.expect_error('select public.delete_my_account()', '%STAFF_CONTACT_ADMIN%');
select pg_temp.logout();

insert into favorites(customer_id, shop_id) select :CUST2, id from shops limit 1 on conflict do nothing;
select count(*) > 0 as had_orders from orders where customer_id = :CUST2 \gset
select pg_temp.login(:CUST2);
select public.delete_my_account();
select pg_temp.logout();
select pg_temp.check((select full_name = 'حساب محذوف' and phone is null and is_suspended from profiles where id = :CUST2), 'profile anonymised');
select pg_temp.check((select email like 'deleted+%' and encrypted_password is null from auth.users where id = :CUST2), 'login disabled, phone freed');
select pg_temp.check((select count(*) from favorites where customer_id = :CUST2) = 0 and (select count(*) from user_roles where user_id = :CUST2) = 0, 'personal data removed');
select pg_temp.check((select count(*) from orders where customer_id = :CUST2 and (customer_phone <> '-' or delivery_address is not null)) = 0, 'orders kept without name/phone/address');
