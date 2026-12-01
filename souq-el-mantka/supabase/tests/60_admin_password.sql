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
\set CUST '''aaaaaaaa-0000-0000-0000-000000000003'''

insert into auth.sessions(user_id) values (:CUST);
select pg_temp.login(:CUST);
select pg_temp.expect_error(format($$select public.admin_set_user_password(%L, 'newpass123')$$, :CUST), '%FORBIDDEN%');
select pg_temp.logout();
select pg_temp.login(:ADMIN);
select pg_temp.expect_error(format($$select public.admin_set_user_password(%L, 'short')$$, :CUST), '%PASSWORD_TOO_SHORT%');
select pg_temp.expect_error($$select public.admin_set_user_password(gen_random_uuid(), 'newpass123')$$, '%NOT_FOUND%');
select public.admin_set_user_password(:CUST, 'newpass123');
select pg_temp.logout();
select pg_temp.check((select encrypted_password = crypt('newpass123', encrypted_password) from auth.users where id = :CUST), 'password hash set (bcrypt)');
select pg_temp.check((select count(*) from auth.sessions where user_id = :CUST) = 0, 'old sessions signed out');
select pg_temp.check((select count(*) from notifications where type = 'password_reset' and user_id = :CUST) = 1, 'user notified');
select pg_temp.check((select count(*) from audit_logs where action = 'reset_password') = 1, 'reset audited');
