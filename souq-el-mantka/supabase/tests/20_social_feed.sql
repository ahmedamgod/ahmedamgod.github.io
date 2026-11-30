-- Social feed: posts, likes, comments, moderation, follower notifications.
-- Runs after 10_order_lifecycle.sql (reuses its users and shop).
\set ON_ERROR_STOP 1
\set ADMIN    '''aaaaaaaa-0000-0000-0000-000000000001'''
\set MERCH    '''aaaaaaaa-0000-0000-0000-000000000002'''
\set CUST     '''aaaaaaaa-0000-0000-0000-000000000003'''
\set CUST2    '''aaaaaaaa-0000-0000-0000-000000000004'''
\set MERCH2   '''aaaaaaaa-0000-0000-0000-000000000007'''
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

select id as shop_id from shops where name = 'سوبر ماركت الخير' \gset
select public.admin_set_suspended(:CUST2, false) from (select pg_temp.login(:ADMIN)) x; select pg_temp.logout();

-- a customer follows (favorites) the shop
select pg_temp.login(:CUST);
insert into favorites(customer_id, shop_id) values (auth.uid(), :'shop_id');
select pg_temp.logout();

-- merchant publishes an offer
select pg_temp.login(:MERCH);
insert into posts(shop_id, type, title, body, coupon_code, likes_count, is_hidden)
values (:'shop_id', 'offer', 'خصم 20% على الزيت', 'العرض لحد آخر الأسبوع', 'OIL20', 999, true) returning id as post1 \gset
select pg_temp.check((select likes_count = 0 and not is_hidden from posts where id = :'post1'), 'counters and moderation flags cannot be forged');
insert into posts(shop_id, type, body) values (:'shop_id', 'recipe', 'طريقة عمل الكشري: ...') returning id as post2 \gset
select pg_temp.expect_error(format($$update posts set is_hidden = true where id = %L$$, :'post1'), '%FORBIDDEN_FIELD%');
select pg_temp.logout();
select pg_temp.check((select count(*) from notifications where type = 'new_offer' and user_id = :CUST) = 1, 'follower notified about the new offer');
select pg_temp.check((select count(*) from notifications where type = 'new_offer') = 1, 'recipe posts do not notify');

-- another merchant cannot post as this shop or edit its posts
select pg_temp.login(:MERCH2);
select pg_temp.expect_error(format($$insert into posts(shop_id, body) values (%L, 'x')$$, :'shop_id'), '%row-level security%');
update posts set body = 'hacked' where id = :'post1';
select pg_temp.logout();
select pg_temp.check((select body from posts where id = :'post1') = 'العرض لحد آخر الأسبوع', 'other merchant cannot edit post');

-- anonymous visitors can read the feed
set role anon;
select pg_temp.check((select count(*) from public.get_feed()) = 2, 'anon sees the feed');
select pg_temp.check((select count(*) from public.get_feed('recipe')) = 1, 'feed type filter');
reset role;

-- likes
select pg_temp.login(:CUST);
select pg_temp.check(public.toggle_post_like(:'post1') = true, 'like');
select pg_temp.check((select liked_by_me from public.get_feed() where id = :'post1'), 'liked_by_me');
select pg_temp.check(public.toggle_post_like(:'post1') = false, 'unlike');
select public.toggle_post_like(:'post1');
select pg_temp.expect_error(format($$insert into post_likes(post_id, user_id) values (%L, %L)$$, :'post2', :CUST2), '%row-level security%');
select pg_temp.logout();
select pg_temp.login(:CUST2); select public.toggle_post_like(:'post1'); select pg_temp.logout();
select pg_temp.check((select likes_count from posts where id = :'post1') = 2, 'likes counted');

-- comments
select pg_temp.login(:CUST);
insert into post_comments(post_id, body, user_id, author_name) values (:'post1', 'هو العرض على كل الأنواع؟', :CUST2, 'fake') returning id as c1 \gset
select pg_temp.check((select user_id from post_comments where id = :c1) = :CUST, 'comment author taken from the session, not the client');
select pg_temp.check((select author_name from post_comments where id = :c1) = 'سارة', 'author name from profile');
update post_comments set body = 'edited' where id = :c1;
select pg_temp.check((select body from post_comments where id = :c1) <> 'edited', 'customers cannot edit comments (RLS)');
select pg_temp.logout();
select pg_temp.check((select comments_count from posts where id = :'post1') = 1, 'comments counted');
select pg_temp.check((select count(*) from notifications where type = 'post_comment' and user_id = :MERCH) = 1, 'merchant notified about comment');

-- merchant can delete comments on own posts
select pg_temp.login(:MERCH);
delete from post_comments where id = :c1;
select pg_temp.logout();
select pg_temp.check((select comments_count from posts where id = :'post1') = 0, 'comment removed by shop owner');

-- moderation
select pg_temp.login(:CUST);
select pg_temp.expect_error(format($$select public.admin_moderate_post(%L, true)$$, :'post1'), '%FORBIDDEN_ADMIN_ONLY%');
select pg_temp.logout();
select pg_temp.login(:ADMIN);
select public.admin_moderate_post(:'post1', true, 'مخالف');
select pg_temp.logout();
set role anon;
select pg_temp.check((select count(*) from public.get_feed()) = 1, 'hidden post removed from the feed');
select pg_temp.check((select count(*) from posts where id = :'post1') = 0, 'hidden post not readable publicly');
reset role;
select pg_temp.login(:MERCH);
select pg_temp.check((select count(*) from posts where id = :'post1') = 1, 'owner still sees own hidden post');
select pg_temp.expect_error(format($$select public.toggle_post_like(%L)$$, :'post1'), '%POST_NOT_FOUND%');
select pg_temp.logout();

-- daily posting limit
select pg_temp.login(:MERCH);
do $$ begin for i in 1..8 loop insert into posts(shop_id, body) select id, 'post ' || i from shops where name = 'سوبر ماركت الخير'; end loop; end $$;
select pg_temp.expect_error(format($$insert into posts(shop_id, body) values (%L, 'one too many')$$, :'shop_id'), '%POST_DAILY_LIMIT%');
select pg_temp.logout();
select pg_temp.check((select count(*) from audit_logs where action = 'hide_post') = 1, 'moderation audited');
