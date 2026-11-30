-- SOUQ EL MANTKA – update 1.6: social feed (posts, likes, comments).
-- Run ONCE on a project that already ran setup_all.sql before 1.6.

-- =====================================================================
-- Migration 6: social feed — shops publish offers, recipes, news;
--              customers like and comment. Moderated by admins.
-- =====================================================================

create table public.posts (
  id             uuid primary key default gen_random_uuid(),
  shop_id        uuid not null references public.shops(id) on delete cascade,
  author_id      uuid not null references public.profiles(id),
  type           text not null default 'offer' check (type in ('offer', 'recipe', 'news', 'product')),
  title          text check (char_length(title) <= 120),
  body           text not null check (char_length(body) between 1 and 3000),
  images         text[] not null default '{}' check (cardinality(images) <= 6),
  product_id     uuid references public.products(id) on delete set null,
  coupon_code    text check (coupon_code is null or coupon_code ~ '^[A-Z0-9_-]{3,20}$'),
  valid_until    timestamptz,
  is_hidden      boolean not null default false,
  hidden_reason  text,
  likes_count    int not null default 0,
  comments_count int not null default 0,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);
create index posts_feed_idx on public.posts(created_at desc) where not is_hidden;
create index posts_shop_idx on public.posts(shop_id, created_at desc);
create trigger posts_updated before update on public.posts for each row execute function public.tg_set_updated_at();

create table public.post_likes (
  post_id    uuid not null references public.posts(id) on delete cascade,
  user_id    uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (post_id, user_id)
);
create index post_likes_user_idx on public.post_likes(user_id);

create table public.post_comments (
  id          bigint generated always as identity primary key,
  post_id     uuid not null references public.posts(id) on delete cascade,
  user_id     uuid not null references public.profiles(id) on delete cascade,
  author_name text not null default '',
  body        text not null check (char_length(body) between 1 and 500),
  is_hidden   boolean not null default false,
  created_at  timestamptz not null default now()
);
create index post_comments_post_idx on public.post_comments(post_id, created_at);

-- ---------------------------------------------------------------- guards & counters
create or replace function public.tg_guard_post()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_today int;
begin
  if public._internal() or auth.uid() is null then return new; end if;
  if tg_op = 'INSERT' then
    if not public.is_admin() then
      if not exists (select 1 from public.shops where id = new.shop_id and status = 'approved') then
        raise exception 'SHOP_NOT_APPROVED';
      end if;
      select count(*) into v_today from public.posts where shop_id = new.shop_id and created_at > now() - interval '24 hours';
      if v_today >= 10 then raise exception 'POST_DAILY_LIMIT'; end if;
    end if;
    new.author_id := auth.uid(); new.likes_count := 0; new.comments_count := 0;
    if not public.is_admin() then new.is_hidden := false; new.hidden_reason := null; end if;
    if new.product_id is not null and not exists (select 1 from public.products where id = new.product_id and shop_id = new.shop_id) then
      raise exception 'PRODUCT_NOT_IN_SHOP';
    end if;
    return new;
  end if;
  if not public.is_admin() and (new.is_hidden is distinct from old.is_hidden or new.hidden_reason is distinct from old.hidden_reason
      or new.likes_count is distinct from old.likes_count or new.comments_count is distinct from old.comments_count
      or new.shop_id is distinct from old.shop_id or new.author_id is distinct from old.author_id) then
    raise exception 'FORBIDDEN_FIELD:post_admin_fields' using errcode = '42501';
  end if;
  return new;
end $$;
create trigger posts_guard before insert or update on public.posts for each row execute function public.tg_guard_post();

create or replace function public.tg_post_like_count()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  perform set_config('souq.internal', 'on', true);
  update public.posts set likes_count = greatest(0, likes_count + case when tg_op = 'INSERT' then 1 else -1 end)
   where id = coalesce(new.post_id, old.post_id);
  perform set_config('souq.internal', 'off', true);
  return coalesce(new, old);
end $$;
create trigger post_likes_count after insert or delete on public.post_likes for each row execute function public.tg_post_like_count();

create or replace function public.tg_post_comment()
returns trigger language plpgsql security definer set search_path = public as $$
declare p public.posts;
begin
  if tg_op = 'INSERT' then
    -- spam protection: max 20 comments per user per hour
    if (select count(*) from public.post_comments where user_id = new.user_id and created_at > now() - interval '1 hour') > 20 then
      raise exception 'COMMENT_RATE_LIMIT';
    end if;
  end if;
  perform set_config('souq.internal', 'on', true);
  update public.posts set comments_count = (select count(*) from public.post_comments where post_id = coalesce(new.post_id, old.post_id) and not is_hidden)
   where id = coalesce(new.post_id, old.post_id) returning * into p;
  perform set_config('souq.internal', 'off', true);
  if tg_op = 'INSERT' and p.author_id is distinct from new.user_id then
    perform public._notify(public.shop_owner(p.shop_id), 'post_comment', 'تعليق جديد على منشورك',
      left(new.body, 140), null, 'normal', jsonb_build_object('post_id', p.id, 'title_en', 'New comment on your post'));
  end if;
  return coalesce(new, old);
end $$;
create trigger post_comments_after after insert or update or delete on public.post_comments for each row execute function public.tg_post_comment();

create or replace function public.tg_comment_defaults()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    new.user_id := auth.uid();
    new.author_name := coalesce(nullif(split_part((select full_name from public.profiles where id = auth.uid()), ' ', 1), ''), 'عميل');
    if not public.is_admin() then new.is_hidden := false; end if;
  elsif not public.is_admin() and not public._internal() then
    raise exception 'FORBIDDEN' using errcode = '42501';
  end if;
  return new;
end $$;
create trigger post_comments_defaults before insert or update on public.post_comments for each row execute function public.tg_comment_defaults();

-- followers (customers who favorited the shop) hear about new offers
create or replace function public.tg_post_notify_followers()
returns trigger language plpgsql security definer set search_path = public as $$
declare s public.shops;
begin
  if new.type <> 'offer' or new.is_hidden then return new; end if;
  select * into s from public.shops where id = new.shop_id;
  insert into public.notifications(user_id, type, title, body, data)
  select f.customer_id, 'new_offer', 'عرض جديد من ' || s.name, left(coalesce(new.title, new.body), 140),
         jsonb_build_object('post_id', new.id, 'shop_id', s.id, 'title_en', 'New offer from ' || coalesce(s.name_en, s.name))
    from public.favorites f where f.shop_id = new.shop_id and f.customer_id <> new.author_id;
  return new;
end $$;
create trigger posts_notify after insert on public.posts for each row execute function public.tg_post_notify_followers();

-- ---------------------------------------------------------------- feed API
create or replace function public.get_feed(
  p_type text default null, p_shop uuid default null, p_city_id bigint default null,
  p_before timestamptz default null, p_limit int default 20)
returns table (
  id uuid, shop_id uuid, type text, title text, body text, images text[], product_id uuid, coupon_code text,
  valid_until timestamptz, likes_count int, comments_count int, created_at timestamptz,
  shop_name text, shop_name_en text, shop_logo text, shop_category_id bigint, liked_by_me boolean,
  product_name text, product_price numeric)
language sql stable security definer set search_path = public as $$
  select p.id, p.shop_id, p.type, p.title, p.body, p.images, p.product_id, p.coupon_code, p.valid_until,
         p.likes_count, p.comments_count, p.created_at,
         s.name, s.name_en, s.logo_url, s.category_id,
         exists (select 1 from public.post_likes l where l.post_id = p.id and l.user_id = auth.uid()),
         pr.name, pr.price
    from public.posts p
    join public.shops s on s.id = p.shop_id and s.status = 'approved'
    left join public.products pr on pr.id = p.product_id and not pr.is_deleted
   where not p.is_hidden
     and (p_type is null or p.type = p_type)
     and (p_shop is null or p.shop_id = p_shop)
     and (p_city_id is null or s.city_id = p_city_id)
     and (p_before is null or p.created_at < p_before)
   order by p.created_at desc
   limit least(greatest(p_limit, 1), 50)
$$;

create or replace function public.toggle_post_like(p_post uuid)
returns boolean language plpgsql security definer set search_path = public as $$
declare v_uid uuid := public._require_user();
begin
  if not exists (select 1 from public.posts where id = p_post and not is_hidden) then raise exception 'POST_NOT_FOUND' using errcode = 'P0002'; end if;
  delete from public.post_likes where post_id = p_post and user_id = v_uid;
  if found then return false; end if;
  insert into public.post_likes(post_id, user_id) values (p_post, v_uid);
  return true;
end $$;

create or replace function public.admin_moderate_post(p_post uuid, p_hidden boolean, p_reason text default null)
returns void language plpgsql security definer set search_path = public as $$
begin
  perform public._require_admin();
  update public.posts set is_hidden = p_hidden, hidden_reason = case when p_hidden then nullif(trim(p_reason), '') end where id = p_post;
  perform public._audit(case when p_hidden then 'hide_post' else 'unhide_post' end, 'post', p_post::text, jsonb_build_object('reason', p_reason));
end $$;

-- ---------------------------------------------------------------- RLS
alter table public.posts enable row level security;
alter table public.post_likes enable row level security;
alter table public.post_comments enable row level security;

create policy posts_read on public.posts for select
  using ((not is_hidden and exists (select 1 from public.shops s where s.id = shop_id and s.status = 'approved'))
         or public.owns_shop(shop_id) or public.is_admin());
create policy posts_insert on public.posts for insert with check (public.owns_shop(shop_id) or public.is_admin());
create policy posts_update on public.posts for update using (public.owns_shop(shop_id) or public.is_admin()) with check (public.owns_shop(shop_id) or public.is_admin());
create policy posts_delete on public.posts for delete using (public.owns_shop(shop_id) or public.is_admin());

create policy post_likes_read on public.post_likes for select using (true);
create policy post_likes_own on public.post_likes for insert with check (user_id = auth.uid());
create policy post_likes_own_delete on public.post_likes for delete using (user_id = auth.uid());

create policy comments_read on public.post_comments for select
  using (not is_hidden or user_id = auth.uid() or public.is_admin()
         or exists (select 1 from public.posts p where p.id = post_id and public.owns_shop(p.shop_id)));
create policy comments_insert on public.post_comments for insert to authenticated
  with check (exists (select 1 from public.posts p where p.id = post_id and not p.is_hidden));
create policy comments_delete on public.post_comments for delete
  using (user_id = auth.uid() or public.is_admin() or exists (select 1 from public.posts p where p.id = post_id and public.owns_shop(p.shop_id)));
create policy comments_admin_update on public.post_comments for update using (public.is_admin()) with check (public.is_admin());

-- ---------------------------------------------------------------- privileges
grant select, insert, update, delete on public.posts, public.post_likes, public.post_comments to anon, authenticated;
grant all on public.posts, public.post_likes, public.post_comments to service_role;
grant usage, select on all sequences in schema public to anon, authenticated, service_role;
revoke execute on all functions in schema public from public, anon, authenticated;
-- re-grant everything the earlier migrations granted + the new feed API
grant execute on function public.has_role(public.app_role, uuid), public.is_admin(uuid), public.is_support(uuid),
  public.is_supervisor(uuid), public.owns_shop(uuid, uuid), public.my_merchant_id(), public.can_view_order(uuid),
  public.shop_owner(uuid), public.my_roles(), public.server_now(), public.setting(text),
  public.setting_num(text, text, numeric), public.is_open_now(public.shops), public.shop_plan(uuid),
  public.order_transition_allowed(public.order_status, public.order_status, text, public.fulfillment_type),
  public.nearby_shops(double precision, double precision, bigint, bigint, bigint, text, int),
  public.get_feed(text, uuid, bigint, timestamptz, int)
  to anon, authenticated;
grant execute on function
  public.place_order(uuid, jsonb, public.fulfillment_type, uuid, text, double precision, double precision, bigint, text, text),
  public.check_coupon(uuid, text, numeric), public.customer_cancel_order(uuid, text),
  public.merchant_respond_order(uuid, boolean, text), public.merchant_update_order_status(uuid, public.order_status, text),
  public.merchant_reply_review(uuid, text), public.merchant_request_subscription(uuid, bigint, int),
  public.merchant_dashboard(uuid), public.merchant_performance(timestamptz),
  public.register_merchant(text, text, text, text, jsonb), public.submit_review(uuid, int, text),
  public.mark_notifications_read(bigint[]), public.process_order_timers(),
  public.control_center_queue(text), public.control_center_order(uuid),
  public.support_claim_order(uuid, boolean), public.support_release_order(uuid),
  public.support_log_call(uuid, text, public.call_outcome, text), public.support_add_note(uuid, text),
  public.support_message_customer(uuid, text), public.support_remind_merchant(uuid), public.support_cancel_order(uuid, text),
  public.employee_performance(timestamptz), public.admin_assign_escalation(uuid, uuid), public.admin_cancel_order(uuid, text),
  public.admin_dashboard(), public.admin_set_shop_status(uuid, public.approval_status, text),
  public.admin_update_shop_monetization(uuid, numeric, timestamptz, boolean), public.admin_set_product_sponsored(uuid, boolean, timestamptz),
  public.admin_find_user(text), public.admin_set_role(uuid, public.app_role, boolean), public.admin_set_suspended(uuid, boolean),
  public.admin_update_employee(uuid, text, boolean, boolean, boolean), public.admin_update_setting(text, jsonb),
  public.admin_activate_subscription(uuid, text, text), public.admin_settle_commissions(uuid, text, text),
  public.admin_record_payment(text, uuid, numeric, text, text, text),
  public.toggle_post_like(uuid), public.admin_moderate_post(uuid, boolean, text)
  to authenticated;
grant execute on all functions in schema public to service_role;
