-- SOUQ EL MANTKA – full database setup (all migrations + seed) in ONE file.
-- Generated from supabase/migrations/*.sql + seed.sql. Run once on a NEW project.

-- ===================== migrations/20261130000001_schema.sql =====================
-- =====================================================================
-- SOUQ EL MANTKA – سوق المنطقة
-- Migration 1: types, tables, constraints, indexes
-- =====================================================================
create extension if not exists pgcrypto;

-- ---------------------------------------------------------------- enums
create type public.app_role as enum ('customer', 'merchant', 'support', 'super_admin');

create type public.approval_status as enum ('pending', 'approved', 'rejected', 'suspended');

create type public.order_status as enum (
  'PENDING', 'ESCALATED', 'ACCEPTED', 'REJECTED', 'PREPARING',
  'READY', 'OUT_FOR_DELIVERY', 'COMPLETED', 'CANCELLED'
);

create type public.fulfillment_type as enum ('delivery', 'pickup');

create type public.escalation_status as enum ('open', 'in_progress', 'resolved');

create type public.call_outcome as enum (
  -- calls to the merchant
  'merchant_answered',
  'merchant_confirmed',        -- merchant SAID they will accept; does NOT change the order
  'merchant_needs_more_time',
  'merchant_rejected',         -- merchant SAID they will reject; does NOT change the order
  'merchant_no_answer',
  'merchant_invalid_number',
  -- calls to the customer
  'customer_informed_delay',
  'customer_wants_to_wait',
  'customer_requested_cancel',
  'customer_no_answer'
);

create type public.subscription_status as enum ('pending_payment', 'active', 'expired', 'cancelled');
create type public.payment_status as enum ('pending', 'paid', 'failed', 'refunded', 'void');
create type public.commission_status as enum ('due', 'paid', 'waived');
create type public.ticket_status as enum ('open', 'in_progress', 'resolved', 'closed');

-- ---------------------------------------------------------------- generic updated_at trigger
create or replace function public.tg_set_updated_at() returns trigger
language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end $$;

-- ---------------------------------------------------------------- locations
create table public.cities (
  id            bigint generated always as identity primary key,
  name_ar       text not null,
  name_en       text not null,
  governorate_ar text not null,
  governorate_en text not null,
  lat           double precision,
  lng           double precision,
  is_active     boolean not null default true,
  created_at    timestamptz not null default now(),
  unique (name_en, governorate_en)
);

create table public.neighborhoods (
  id          bigint generated always as identity primary key,
  city_id     bigint not null references public.cities(id) on delete cascade,
  name_ar     text not null,
  name_en     text not null,
  lat         double precision,
  lng         double precision,
  is_active   boolean not null default true,
  created_at  timestamptz not null default now(),
  unique (city_id, name_en)
);
create index neighborhoods_city_idx on public.neighborhoods(city_id);

-- ---------------------------------------------------------------- users
create table public.profiles (
  id              uuid primary key references auth.users(id) on delete cascade,
  full_name       text not null default '',
  phone           text unique check (phone is null or phone ~ '^\+?[0-9]{8,15}$'),
  email           text,
  avatar_url      text,
  city_id         bigint references public.cities(id),
  neighborhood_id bigint references public.neighborhoods(id),
  address_text    text,
  lat             double precision check (lat is null or lat between -90 and 90),
  lng             double precision check (lng is null or lng between -180 and 180),
  locale          text not null default 'ar' check (locale in ('ar', 'en')),
  is_suspended    boolean not null default false,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);
create trigger profiles_updated before update on public.profiles
  for each row execute function public.tg_set_updated_at();

create table public.user_roles (
  id          bigint generated always as identity primary key,
  user_id     uuid not null references public.profiles(id) on delete cascade,
  role        public.app_role not null,
  granted_by  uuid references public.profiles(id),
  created_at  timestamptz not null default now(),
  unique (user_id, role)
);
create index user_roles_role_idx on public.user_roles(role);

-- ---------------------------------------------------------------- catalog
create table public.categories (
  id          bigint generated always as identity primary key,
  slug        text not null unique check (slug ~ '^[a-z0-9-]+$'),
  name_ar     text not null,
  name_en     text not null,
  icon        text not null default 'store',
  color       text not null default '#2E8B57',
  sort_order  int  not null default 0,
  is_active   boolean not null default true,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create trigger categories_updated before update on public.categories
  for each row execute function public.tg_set_updated_at();

create table public.merchants (
  id                  uuid primary key default gen_random_uuid(),
  user_id             uuid not null unique references public.profiles(id) on delete cascade,
  owner_name          text not null,
  phone               text not null check (phone ~ '^\+?[0-9]{8,15}$'),
  commercial_register text,
  tax_card            text,
  status              public.approval_status not null default 'pending',
  approved_at         timestamptz,
  approved_by         uuid references public.profiles(id),
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now()
);
create trigger merchants_updated before update on public.merchants
  for each row execute function public.tg_set_updated_at();

create table public.shops (
  id                uuid primary key default gen_random_uuid(),
  merchant_id       uuid not null references public.merchants(id) on delete cascade,
  category_id       bigint not null references public.categories(id),
  name              text not null check (char_length(name) between 2 and 80),
  name_en           text,
  description       text check (char_length(description) <= 1000),
  logo_url          text,
  cover_url         text,
  gallery           text[] not null default '{}',
  phone             text not null check (phone ~ '^\+?[0-9]{8,15}$'),
  whatsapp          text check (whatsapp is null or whatsapp ~ '^\+?[0-9]{8,15}$'),
  city_id           bigint not null references public.cities(id),
  neighborhood_id   bigint references public.neighborhoods(id),
  address           text not null,
  lat               double precision check (lat is null or lat between -90 and 90),
  lng               double precision check (lng is null or lng between -180 and 180),
  -- {"sat":{"open":"09:00","close":"23:00","closed":false}, ...}
  working_hours     jsonb not null default '{}'::jsonb,
  is_open           boolean not null default true,     -- manual open/closed switch
  offers_delivery   boolean not null default true,
  offers_pickup     boolean not null default true,
  delivery_fee      numeric(10,2) not null default 0 check (delivery_fee >= 0),
  min_order         numeric(10,2) not null default 0 check (min_order >= 0),
  delivery_radius_km numeric(6,2) not null default 5 check (delivery_radius_km > 0),
  status            public.approval_status not null default 'pending',
  status_reason     text,
  commission_rate   numeric(5,4) check (commission_rate is null or commission_rate between 0 and 1),
  is_featured       boolean not null default false,
  featured_until    timestamptz,
  rating_avg        numeric(3,2) not null default 0,
  rating_count      int not null default 0,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  check (offers_delivery or offers_pickup)
);
create index shops_merchant_idx on public.shops(merchant_id);
create index shops_category_idx on public.shops(category_id) where status = 'approved';
create index shops_city_idx on public.shops(city_id, neighborhood_id) where status = 'approved';
create index shops_status_idx on public.shops(status);
create index shops_name_search_idx on public.shops using gin (to_tsvector('simple', coalesce(name,'') || ' ' || coalesce(name_en,'') || ' ' || coalesce(description,'')));
create trigger shops_updated before update on public.shops
  for each row execute function public.tg_set_updated_at();

create table public.products (
  id               uuid primary key default gen_random_uuid(),
  shop_id          uuid not null references public.shops(id) on delete cascade,
  name             text not null check (char_length(name) between 1 and 120),
  name_en          text,
  description      text check (char_length(description) <= 2000),
  price            numeric(10,2) not null check (price >= 0),
  compare_at_price numeric(10,2) check (compare_at_price is null or compare_at_price > 0),
  unit             text not null default 'piece',
  is_available     boolean not null default true,
  is_sponsored     boolean not null default false,
  sponsored_until  timestamptz,
  sort_order       int not null default 0,
  is_deleted       boolean not null default false,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);
create index products_shop_idx on public.products(shop_id) where not is_deleted;
create index products_search_idx on public.products using gin (to_tsvector('simple', coalesce(name,'') || ' ' || coalesce(name_en,'') || ' ' || coalesce(description,'')));
create trigger products_updated before update on public.products
  for each row execute function public.tg_set_updated_at();

create table public.product_images (
  id          bigint generated always as identity primary key,
  product_id  uuid not null references public.products(id) on delete cascade,
  url         text not null,
  sort_order  int not null default 0,
  created_at  timestamptz not null default now()
);
create index product_images_product_idx on public.product_images(product_id);

-- quantity NULL = stock not tracked (always available while is_available)
create table public.inventory (
  product_id          uuid primary key references public.products(id) on delete cascade,
  quantity            int check (quantity is null or quantity >= 0),
  low_stock_threshold int not null default 3 check (low_stock_threshold >= 0),
  updated_at          timestamptz not null default now()
);
create trigger inventory_updated before update on public.inventory
  for each row execute function public.tg_set_updated_at();

-- ---------------------------------------------------------------- monetization config
create table public.subscription_plans (
  id                bigint generated always as identity primary key,
  code              text not null unique,
  name_ar           text not null,
  name_en           text not null,
  price_monthly     numeric(10,2) not null check (price_monthly >= 0),
  max_products      int check (max_products is null or max_products > 0),
  featured_included boolean not null default false,
  features_ar       text[] not null default '{}',
  features_en       text[] not null default '{}',
  is_active         boolean not null default true,
  sort_order        int not null default 0,
  created_at        timestamptz not null default now()
);

create table public.subscriptions (
  id            uuid primary key default gen_random_uuid(),
  shop_id       uuid not null references public.shops(id) on delete cascade,
  plan_id       bigint not null references public.subscription_plans(id),
  status        public.subscription_status not null default 'pending_payment',
  price         numeric(10,2) not null check (price >= 0),
  months        int not null default 1 check (months between 1 and 12),
  starts_at     timestamptz,
  ends_at       timestamptz,
  activated_by  uuid references public.profiles(id),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
create index subscriptions_shop_idx on public.subscriptions(shop_id, status);
create trigger subscriptions_updated before update on public.subscriptions
  for each row execute function public.tg_set_updated_at();

create table public.coupons (
  id                 uuid primary key default gen_random_uuid(),
  code               text not null check (code ~ '^[A-Z0-9_-]{3,20}$'),
  shop_id            uuid references public.shops(id) on delete cascade,  -- NULL = platform-wide
  title              text,
  discount_type      text not null check (discount_type in ('percent', 'fixed')),
  value              numeric(10,2) not null check (value > 0),
  min_order          numeric(10,2) not null default 0,
  max_discount       numeric(10,2),
  starts_at          timestamptz not null default now(),
  ends_at            timestamptz,
  usage_limit        int,
  per_customer_limit int not null default 1,
  used_count         int not null default 0,
  is_active          boolean not null default true,
  created_by         uuid references public.profiles(id),
  created_at         timestamptz not null default now(),
  check (discount_type <> 'percent' or value <= 100)
);
create unique index coupons_code_scope_idx on public.coupons(code, coalesce(shop_id, '00000000-0000-0000-0000-000000000000'::uuid));

-- ---------------------------------------------------------------- orders
create sequence public.order_number_seq start 1001;

create table public.orders (
  id                        uuid primary key default gen_random_uuid(),
  order_number              bigint not null unique default nextval('public.order_number_seq'),
  client_request_id         uuid not null,          -- idempotency key generated by the client
  customer_id               uuid not null references public.profiles(id),
  shop_id                   uuid not null references public.shops(id),
  status                    public.order_status not null default 'PENDING',
  fulfillment               public.fulfillment_type not null,
  payment_method            text not null default 'cash' check (payment_method in ('cash')),
  subtotal                  numeric(10,2) not null check (subtotal >= 0),
  discount                  numeric(10,2) not null default 0 check (discount >= 0),
  delivery_fee              numeric(10,2) not null default 0 check (delivery_fee >= 0),
  total                     numeric(10,2) not null check (total >= 0),
  coupon_id                 uuid references public.coupons(id),
  commission_rate           numeric(5,4) not null default 0,
  customer_name             text not null,
  customer_phone            text not null,
  delivery_address          text,
  delivery_lat              double precision,
  delivery_lng              double precision,
  neighborhood_id           bigint references public.neighborhoods(id),
  notes                     text check (char_length(notes) <= 500),
  -- lifecycle timestamps (all server-side)
  created_at                timestamptz not null default now(),
  merchant_notified_at      timestamptz,
  reminder_sent_at          timestamptz,
  escalated_at              timestamptz,
  supervisor_notified_at    timestamptz,
  customer_delay_notified_at timestamptz,
  responded_at              timestamptz,             -- first accept / reject by merchant
  accepted_at               timestamptz,
  completed_at              timestamptz,
  cancelled_at              timestamptz,
  cancel_reason             text,
  cancelled_by_role         text,
  reject_reason             text,
  updated_at                timestamptz not null default now(),
  unique (customer_id, client_request_id),
  check (fulfillment = 'pickup' or delivery_address is not null)
);
create index orders_customer_idx on public.orders(customer_id, created_at desc);
create index orders_shop_idx on public.orders(shop_id, created_at desc);
create index orders_status_idx on public.orders(status, created_at);
create index orders_open_idx on public.orders(created_at) where status in ('PENDING', 'ESCALATED');
create trigger orders_updated before update on public.orders
  for each row execute function public.tg_set_updated_at();

create table public.order_items (
  id            bigint generated always as identity primary key,
  order_id      uuid not null references public.orders(id) on delete cascade,
  product_id    uuid not null references public.products(id),
  product_name  text not null,
  unit_price    numeric(10,2) not null check (unit_price >= 0),
  quantity      int not null check (quantity between 1 and 999),
  line_total    numeric(10,2) not null check (line_total >= 0)
);
create index order_items_order_idx on public.order_items(order_id);

create table public.order_status_history (
  id          bigint generated always as identity primary key,
  order_id    uuid not null references public.orders(id) on delete cascade,
  from_status public.order_status,
  to_status   public.order_status not null,
  actor_id    uuid references public.profiles(id),
  actor_role  text not null check (actor_role in ('customer','merchant','support','admin','system')),
  note        text,
  created_at  timestamptz not null default now()
);
create index order_status_history_order_idx on public.order_status_history(order_id, created_at);

-- every non-status event too (notifications sent, reminders, assignments, calls...)
create table public.order_activity (
  id          bigint generated always as identity primary key,
  order_id    uuid not null references public.orders(id) on delete cascade,
  event       text not null,
  actor_id    uuid references public.profiles(id),
  actor_role  text not null default 'system',
  details     jsonb not null default '{}'::jsonb,
  created_at  timestamptz not null default now()
);
create index order_activity_order_idx on public.order_activity(order_id, created_at);

-- ---------------------------------------------------------------- order follow-up
create table public.support_employees (
  user_id          uuid primary key references public.profiles(id) on delete cascade,
  employee_code    text unique,
  is_supervisor    boolean not null default false,
  is_active        boolean not null default true,
  can_cancel_on_customer_request boolean not null default true,
  created_by       uuid references public.profiles(id),
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);
create trigger support_employees_updated before update on public.support_employees
  for each row execute function public.tg_set_updated_at();

create table public.order_escalations (
  id                      uuid primary key default gen_random_uuid(),
  order_id                uuid not null unique references public.orders(id) on delete cascade,
  status                  public.escalation_status not null default 'open',
  level                   text not null default 'support' check (level in ('support', 'supervisor')),
  escalated_at            timestamptz not null default now(),
  supervisor_notified_at  timestamptz,
  assigned_to             uuid references public.profiles(id),
  assigned_at             timestamptz,
  lock_expires_at         timestamptz,
  first_contact_at        timestamptz,
  resolved_at             timestamptz,
  resolution              text,
  updated_at              timestamptz not null default now()
);
create index order_escalations_status_idx on public.order_escalations(status, escalated_at);
create index order_escalations_assignee_idx on public.order_escalations(assigned_to) where status <> 'resolved';
create trigger order_escalations_updated before update on public.order_escalations
  for each row execute function public.tg_set_updated_at();

create table public.employee_assignments (
  id              bigint generated always as identity primary key,
  escalation_id   uuid not null references public.order_escalations(id) on delete cascade,
  order_id        uuid not null references public.orders(id) on delete cascade,
  employee_id     uuid not null references public.profiles(id),
  assigned_by     uuid references public.profiles(id),
  assigned_at     timestamptz not null default now(),
  released_at     timestamptz,
  release_reason  text
);
create index employee_assignments_employee_idx on public.employee_assignments(employee_id, assigned_at desc);
create index employee_assignments_order_idx on public.employee_assignments(order_id);

create table public.call_attempts (
  id            bigint generated always as identity primary key,
  order_id      uuid not null references public.orders(id) on delete cascade,
  escalation_id uuid references public.order_escalations(id) on delete set null,
  employee_id   uuid not null references public.profiles(id),
  target        text not null check (target in ('merchant', 'customer')),
  phone_number  text not null,
  outcome       public.call_outcome not null,
  notes         text check (char_length(notes) <= 1000),
  attempted_at  timestamptz not null default now(),   -- server time when the record was saved
  -- telephony provider fields stay NULL until a provider is integrated;
  -- the UI never claims a call was completed based on a button press.
  provider_call_id text,
  provider_status  text,
  created_at    timestamptz not null default now()
);
create index call_attempts_order_idx on public.call_attempts(order_id, attempted_at);
create index call_attempts_employee_idx on public.call_attempts(employee_id, attempted_at desc);

create table public.follow_up_notes (
  id           bigint generated always as identity primary key,
  order_id     uuid not null references public.orders(id) on delete cascade,
  employee_id  uuid not null references public.profiles(id),
  note         text not null check (char_length(note) between 1 and 2000),
  created_at   timestamptz not null default now()
);
create index follow_up_notes_order_idx on public.follow_up_notes(order_id, created_at);

-- ---------------------------------------------------------------- money records
create table public.payments (
  id              uuid primary key default gen_random_uuid(),
  kind            text not null check (kind in ('subscription', 'commission', 'advertisement', 'featured')),
  shop_id         uuid references public.shops(id) on delete set null,
  subscription_id uuid references public.subscriptions(id) on delete set null,
  amount          numeric(10,2) not null check (amount >= 0),
  -- 'gateway' is reserved for a real payment integration (not configured in the MVP)
  method          text not null check (method in ('cash', 'bank_transfer', 'instapay', 'vodafone_cash', 'gateway')),
  status          public.payment_status not null default 'paid',
  reference       text,
  notes           text,
  recorded_by     uuid references public.profiles(id),
  created_at      timestamptz not null default now()
);
create index payments_shop_idx on public.payments(shop_id, created_at desc);
create index payments_kind_idx on public.payments(kind, created_at desc);

create table public.commissions (
  id          uuid primary key default gen_random_uuid(),
  order_id    uuid not null unique references public.orders(id) on delete cascade,
  shop_id     uuid not null references public.shops(id),
  order_total numeric(10,2) not null,
  rate        numeric(5,4) not null,
  amount      numeric(10,2) not null,
  status      public.commission_status not null default 'due',
  payment_id  uuid references public.payments(id),
  created_at  timestamptz not null default now()
);
create index commissions_shop_idx on public.commissions(shop_id, status);

-- ---------------------------------------------------------------- engagement
create table public.reviews (
  id              uuid primary key default gen_random_uuid(),
  shop_id         uuid not null references public.shops(id) on delete cascade,
  order_id        uuid not null unique references public.orders(id) on delete cascade,
  customer_id     uuid not null references public.profiles(id) on delete cascade,
  customer_name   text not null default '',
  rating          int not null check (rating between 1 and 5),
  comment         text check (char_length(comment) <= 1000),
  merchant_reply  text check (char_length(merchant_reply) <= 1000),
  replied_at      timestamptz,
  is_hidden       boolean not null default false,
  created_at      timestamptz not null default now()
);
create index reviews_shop_idx on public.reviews(shop_id, created_at desc);

create table public.favorites (
  customer_id uuid not null references public.profiles(id) on delete cascade,
  shop_id     uuid not null references public.shops(id) on delete cascade,
  created_at  timestamptz not null default now(),
  primary key (customer_id, shop_id)
);

create table public.notifications (
  id          bigint generated always as identity primary key,
  user_id     uuid not null references public.profiles(id) on delete cascade,
  type        text not null,
  title       text not null,
  body        text not null default '',
  order_id    uuid references public.orders(id) on delete cascade,
  data        jsonb not null default '{}'::jsonb,
  priority    text not null default 'normal' check (priority in ('normal', 'high', 'critical')),
  is_read     boolean not null default false,
  created_at  timestamptz not null default now()
);
create index notifications_user_idx on public.notifications(user_id, is_read, created_at desc);

-- device tokens for Firebase Cloud Messaging (used once FCM is configured)
create table public.push_tokens (
  id          bigint generated always as identity primary key,
  user_id     uuid not null references public.profiles(id) on delete cascade,
  token       text not null unique,
  platform    text not null default 'web',
  created_at  timestamptz not null default now()
);

create table public.advertisements (
  id          uuid primary key default gen_random_uuid(),
  title_ar    text not null,
  title_en    text,
  subtitle_ar text,
  subtitle_en text,
  image_url   text,
  bg_color    text not null default '#123C32',
  placement   text not null default 'home_banner' check (placement in ('home_banner', 'category_top', 'campaign')),
  link_type   text not null default 'none' check (link_type in ('none', 'shop', 'category', 'url')),
  link_value  text,
  shop_id     uuid references public.shops(id) on delete set null,
  price       numeric(10,2) not null default 0,
  starts_at   timestamptz not null default now(),
  ends_at     timestamptz,
  is_active   boolean not null default true,
  sort_order  int not null default 0,
  impressions bigint not null default 0,
  clicks      bigint not null default 0,
  created_at  timestamptz not null default now()
);

create table public.support_tickets (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references public.profiles(id) on delete cascade,
  order_id    uuid references public.orders(id) on delete set null,
  shop_id     uuid references public.shops(id) on delete set null,
  type        text not null default 'complaint' check (type in ('complaint', 'inquiry', 'suggestion')),
  subject     text not null check (char_length(subject) between 3 and 150),
  message     text not null check (char_length(message) between 3 and 3000),
  status      public.ticket_status not null default 'open',
  assigned_to uuid references public.profiles(id),
  reply       text,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index support_tickets_status_idx on public.support_tickets(status, created_at desc);
create trigger support_tickets_updated before update on public.support_tickets
  for each row execute function public.tg_set_updated_at();

-- ---------------------------------------------------------------- platform config + audit
create table public.app_settings (
  key         text primary key,
  value       jsonb not null,
  description text,
  updated_by  uuid references public.profiles(id),
  updated_at  timestamptz not null default now()
);
create trigger app_settings_updated before update on public.app_settings
  for each row execute function public.tg_set_updated_at();

create table public.audit_logs (
  id           bigint generated always as identity primary key,
  actor_id     uuid references public.profiles(id) on delete set null,
  action       text not null,
  entity_type  text not null,
  entity_id    text,
  details      jsonb not null default '{}'::jsonb,
  created_at   timestamptz not null default now()
);
create index audit_logs_created_idx on public.audit_logs(created_at desc);
create index audit_logs_entity_idx on public.audit_logs(entity_type, entity_id);

-- ===================== migrations/20261130000002_core_functions.sql =====================
-- =====================================================================
-- Migration 2: helpers, auth hooks, guards, notifications
-- All privileged logic is SECURITY DEFINER with a fixed search_path and
-- validates the caller explicitly.
-- =====================================================================

-- ---------------------------------------------------------------- settings
create or replace function public.setting(p_key text)
returns jsonb language sql stable security definer set search_path = public as $$
  select value from public.app_settings where key = p_key
$$;

create or replace function public.setting_num(p_key text, p_field text, p_default numeric)
returns numeric language sql stable security definer set search_path = public as $$
  select coalesce((select (value ->> p_field)::numeric from public.app_settings where key = p_key), p_default)
$$;

create or replace function public.server_now()
returns timestamptz language sql stable as $$ select now() $$;

-- ---------------------------------------------------------------- roles
create or replace function public.has_role(p_role public.app_role, p_user uuid default auth.uid())
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.user_roles where user_id = p_user and role = p_role)
$$;

create or replace function public.is_admin(p_user uuid default auth.uid())
returns boolean language sql stable security definer set search_path = public as $$
  select public.has_role('super_admin', p_user)
$$;

create or replace function public.is_support(p_user uuid default auth.uid())
returns boolean language sql stable security definer set search_path = public as $$
  select public.is_admin(p_user) or exists (
    select 1 from public.support_employees se
    join public.user_roles r on r.user_id = se.user_id and r.role = 'support'
    where se.user_id = p_user and se.is_active)
$$;

create or replace function public.is_supervisor(p_user uuid default auth.uid())
returns boolean language sql stable security definer set search_path = public as $$
  select public.is_admin(p_user) or exists (
    select 1 from public.support_employees se
    where se.user_id = p_user and se.is_active and se.is_supervisor)
$$;

create or replace function public.my_merchant_id()
returns uuid language sql stable security definer set search_path = public as $$
  select id from public.merchants where user_id = auth.uid()
$$;

create or replace function public.owns_shop(p_shop uuid, p_user uuid default auth.uid())
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.shops s join public.merchants m on m.id = s.merchant_id
                 where s.id = p_shop and m.user_id = p_user)
$$;

create or replace function public.shop_owner(p_shop uuid)
returns uuid language sql stable security definer set search_path = public as $$
  select m.user_id from public.shops s join public.merchants m on m.id = s.merchant_id where s.id = p_shop
$$;

create or replace function public.my_roles()
returns public.app_role[] language sql stable security definer set search_path = public as $$
  select coalesce(array_agg(role order by role), '{}') from public.user_roles where user_id = auth.uid()
$$;

-- Returns the caller id or raises when not authenticated / suspended.
create or replace function public._require_user()
returns uuid language plpgsql stable security definer set search_path = public as $$
declare v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'AUTH_REQUIRED' using errcode = '28000';
  end if;
  if exists (select 1 from public.profiles where id = v_uid and is_suspended) then
    raise exception 'ACCOUNT_SUSPENDED' using errcode = '42501';
  end if;
  return v_uid;
end $$;

create or replace function public._require_admin()
returns uuid language plpgsql stable security definer set search_path = public as $$
declare v_uid uuid := public._require_user();
begin
  if not public.is_admin(v_uid) then
    raise exception 'FORBIDDEN_ADMIN_ONLY' using errcode = '42501';
  end if;
  return v_uid;
end $$;

create or replace function public._require_support()
returns uuid language plpgsql stable security definer set search_path = public as $$
declare v_uid uuid := public._require_user();
begin
  if not public.is_support(v_uid) then
    raise exception 'FORBIDDEN_SUPPORT_ONLY' using errcode = '42501';
  end if;
  return v_uid;
end $$;

-- ---------------------------------------------------------------- audit
create or replace function public._audit(p_action text, p_entity text, p_entity_id text, p_details jsonb default '{}')
returns void language sql security definer set search_path = public as $$
  insert into public.audit_logs(actor_id, action, entity_type, entity_id, details)
  values (auth.uid(), p_action, p_entity, p_entity_id, coalesce(p_details, '{}'))
$$;

-- generic trigger: records admin changes to configuration tables
create or replace function public.tg_audit_admin_change()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is not null and public.is_admin() then
    insert into public.audit_logs(actor_id, action, entity_type, entity_id, details)
    values (auth.uid(), lower(tg_op), tg_table_name,
            coalesce((case when tg_op = 'DELETE' then to_jsonb(old) else to_jsonb(new) end) ->> 'id',
                     (case when tg_op = 'DELETE' then to_jsonb(old) else to_jsonb(new) end) ->> 'key'),
            jsonb_build_object('old', case when tg_op <> 'INSERT' then to_jsonb(old) end,
                               'new', case when tg_op <> 'DELETE' then to_jsonb(new) end));
  end if;
  return coalesce(new, old);
end $$;

create trigger audit_categories after insert or update or delete on public.categories
  for each row execute function public.tg_audit_admin_change();
create trigger audit_plans after insert or update or delete on public.subscription_plans
  for each row execute function public.tg_audit_admin_change();
create trigger audit_ads after insert or update or delete on public.advertisements
  for each row execute function public.tg_audit_admin_change();
create trigger audit_coupons after insert or update or delete on public.coupons
  for each row execute function public.tg_audit_admin_change();
create trigger audit_products after update or delete on public.products
  for each row execute function public.tg_audit_admin_change();
create trigger audit_tickets after update on public.support_tickets
  for each row execute function public.tg_audit_admin_change();
create trigger audit_cities after insert or update or delete on public.cities
  for each row execute function public.tg_audit_admin_change();
create trigger audit_neighborhoods after insert or update or delete on public.neighborhoods
  for each row execute function public.tg_audit_admin_change();

-- ---------------------------------------------------------------- notifications
create or replace function public._notify(
  p_user uuid, p_type text, p_title text, p_body text,
  p_order uuid default null, p_priority text default 'normal', p_data jsonb default '{}')
returns void language sql security definer set search_path = public as $$
  insert into public.notifications(user_id, type, title, body, order_id, priority, data)
  select p_user, p_type, p_title, coalesce(p_body, ''), p_order, p_priority, coalesce(p_data, '{}')
  where p_user is not null
$$;

create or replace function public._notify_support(p_supervisors_only boolean,
  p_type text, p_title text, p_body text, p_order uuid, p_priority text, p_data jsonb default '{}')
returns int language plpgsql security definer set search_path = public as $$
declare v_count int;
begin
  insert into public.notifications(user_id, type, title, body, order_id, priority, data)
  select distinct u.id, p_type, p_title, p_body, p_order, p_priority, coalesce(p_data, '{}')
  from (
    select se.user_id as id from public.support_employees se
      join public.user_roles r on r.user_id = se.user_id and r.role = 'support'
     where se.is_active and (not p_supervisors_only or se.is_supervisor)
    union
    select user_id from public.user_roles where role = 'super_admin' and p_supervisors_only
  ) u;
  get diagnostics v_count = row_count;
  return v_count;
end $$;

create or replace function public._notify_admins(p_type text, p_title text, p_body text, p_data jsonb default '{}')
returns void language sql security definer set search_path = public as $$
  insert into public.notifications(user_id, type, title, body, data)
  select user_id, p_type, p_title, p_body, coalesce(p_data, '{}') from public.user_roles where role = 'super_admin'
$$;

create or replace function public.mark_notifications_read(p_ids bigint[] default null)
returns int language plpgsql security definer set search_path = public as $$
declare v_uid uuid := public._require_user(); v_n int;
begin
  update public.notifications set is_read = true
   where user_id = v_uid and not is_read and (p_ids is null or id = any(p_ids));
  get diagnostics v_n = row_count;
  return v_n;
end $$;

-- ---------------------------------------------------------------- new auth user → profile
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_phone text := nullif(regexp_replace(coalesce(new.raw_user_meta_data ->> 'phone', new.phone, ''), '[^0-9+]', '', 'g'), '');
begin
  insert into public.profiles(id, full_name, phone, email)
  values (new.id,
          coalesce(nullif(trim(new.raw_user_meta_data ->> 'full_name'), ''), ''),
          v_phone,
          case when new.email like '%@phone.%' then null else new.email end)
  on conflict (id) do nothing;
  insert into public.user_roles(user_id, role) values (new.id, 'customer') on conflict do nothing;
  return new;
end $$;

create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------- column guards
-- Trusted SECURITY DEFINER code sets souq.internal = 'on' (transaction-local)
-- before touching guarded columns on behalf of the system.
create or replace function public._internal()
returns boolean language sql stable as $$
  select coalesce(current_setting('souq.internal', true), '') = 'on'
$$;
-- profiles: users may not change suspension or their login phone
create or replace function public.tg_guard_profile()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if public.is_admin() or auth.uid() is null or public._internal() then return new; end if;
  if new.is_suspended is distinct from old.is_suspended then
    raise exception 'FORBIDDEN_FIELD:is_suspended' using errcode = '42501';
  end if;
  if new.phone is distinct from old.phone and old.phone is not null then
    raise exception 'FORBIDDEN_FIELD:phone' using errcode = '42501';
  end if;
  return new;
end $$;
create trigger profiles_guard before update on public.profiles
  for each row execute function public.tg_guard_profile();

-- shops: merchants cannot self-approve, self-feature, change rating or commission
create or replace function public.tg_guard_shop()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if public.is_admin() or auth.uid() is null or public._internal() then return new; end if;
  if tg_op = 'INSERT' then
    new.status := 'pending'; new.is_featured := false; new.featured_until := null;
    new.rating_avg := 0; new.rating_count := 0; new.commission_rate := null; new.status_reason := null;
    return new;
  end if;
  if new.status is distinct from old.status
     or new.is_featured is distinct from old.is_featured
     or new.featured_until is distinct from old.featured_until
     or new.rating_avg is distinct from old.rating_avg
     or new.rating_count is distinct from old.rating_count
     or new.commission_rate is distinct from old.commission_rate
     or new.status_reason is distinct from old.status_reason
     or new.merchant_id is distinct from old.merchant_id then
    raise exception 'FORBIDDEN_FIELD:shop_admin_fields' using errcode = '42501';
  end if;
  return new;
end $$;
create trigger shops_guard before insert or update on public.shops
  for each row execute function public.tg_guard_shop();

-- products: sponsorship is a paid placement set by admins; enforce plan product limit
create or replace function public.shop_plan(p_shop uuid)
returns public.subscription_plans language sql stable security definer set search_path = public as $$
  select coalesce(
    (select p from public.subscriptions s join public.subscription_plans p on p.id = s.plan_id
      where s.shop_id = p_shop and s.status = 'active' and (s.ends_at is null or s.ends_at > now())
      order by s.ends_at desc nulls first limit 1),
    (select p from public.subscription_plans p where p.code = 'free' limit 1))
$$;

create or replace function public.tg_guard_product()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_plan public.subscription_plans; v_count int;
begin
  if public.is_admin() or auth.uid() is null or public._internal() then return new; end if;
  if tg_op = 'INSERT' then
    new.is_sponsored := false; new.sponsored_until := null;
    v_plan := public.shop_plan(new.shop_id);
    if v_plan.max_products is not null then
      select count(*) into v_count from public.products where shop_id = new.shop_id and not is_deleted;
      if v_count >= v_plan.max_products then
        raise exception 'PLAN_PRODUCT_LIMIT:%', v_plan.max_products using errcode = 'P0001';
      end if;
    end if;
    return new;
  end if;
  if new.is_sponsored is distinct from old.is_sponsored or new.sponsored_until is distinct from old.sponsored_until
     or new.shop_id is distinct from old.shop_id then
    raise exception 'FORBIDDEN_FIELD:product_admin_fields' using errcode = '42501';
  end if;
  return new;
end $$;
create trigger products_guard before insert or update on public.products
  for each row execute function public.tg_guard_product();

-- every product gets an inventory row
create or replace function public.tg_product_inventory()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.inventory(product_id) values (new.id) on conflict do nothing;
  return new;
end $$;
create trigger products_inventory after insert on public.products
  for each row execute function public.tg_product_inventory();

-- reviews: keep shop rating aggregates in sync
create or replace function public.tg_review_rating()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_shop uuid := coalesce(new.shop_id, old.shop_id);
begin
  perform set_config('souq.internal', 'on', true);
  update public.shops s set
    rating_avg   = coalesce((select round(avg(rating)::numeric, 2) from public.reviews where shop_id = v_shop and not is_hidden), 0),
    rating_count = (select count(*) from public.reviews where shop_id = v_shop and not is_hidden)
  where s.id = v_shop;
  perform set_config('souq.internal', 'off', true);
  return coalesce(new, old);
end $$;
create trigger reviews_rating after insert or update or delete on public.reviews
  for each row execute function public.tg_review_rating();

-- ---------------------------------------------------------------- shop opening hours
-- working_hours = {"sat":{"open":"09:00","close":"23:00","closed":false}, ...}
create or replace function public.is_open_now(s public.shops)
returns boolean language plpgsql stable set search_path = public as $$
declare
  v_local timestamp := now() at time zone 'Africa/Cairo';
  v_day text := lower(to_char(v_local, 'dy'));
  v_prev text := lower(to_char(v_local - interval '1 day', 'dy'));
  v_t time := v_local::time;
  d jsonb; p jsonb;
  v_open time; v_close time;
begin
  if not s.is_open or s.status <> 'approved' then return false; end if;
  if s.working_hours is null or s.working_hours = '{}'::jsonb then return true; end if;
  d := s.working_hours -> v_day;
  if d is not null and not coalesce((d ->> 'closed')::boolean, false) then
    v_open := (d ->> 'open')::time; v_close := (d ->> 'close')::time;
    if v_open = v_close then return true; end if;                       -- 24h
    if v_close > v_open and v_t >= v_open and v_t < v_close then return true; end if;
    if v_close < v_open and v_t >= v_open then return true; end if;      -- closes after midnight
  end if;
  p := s.working_hours -> v_prev;                                        -- yesterday's late shift
  if p is not null and not coalesce((p ->> 'closed')::boolean, false) then
    v_open := (p ->> 'open')::time; v_close := (p ->> 'close')::time;
    if v_close < v_open and v_t < v_close then return true; end if;
  end if;
  return false;
end $$;

-- ---------------------------------------------------------------- discovery
create or replace function public.nearby_shops(
  p_lat double precision default null, p_lng double precision default null,
  p_city_id bigint default null, p_neighborhood_id bigint default null,
  p_category_id bigint default null, p_search text default null,
  p_limit int default 50)
returns table (
  id uuid, name text, name_en text, description text, logo_url text, cover_url text,
  category_id bigint, city_id bigint, neighborhood_id bigint, address text, phone text,
  lat double precision, lng double precision, rating_avg numeric, rating_count int,
  offers_delivery boolean, offers_pickup boolean, delivery_fee numeric, min_order numeric,
  is_featured boolean, open_now boolean, distance_km double precision)
language sql stable security definer set search_path = public as $$
  select s.id, s.name, s.name_en, s.description, s.logo_url, s.cover_url,
         s.category_id, s.city_id, s.neighborhood_id, s.address, s.phone,
         s.lat, s.lng, s.rating_avg, s.rating_count,
         s.offers_delivery, s.offers_pickup, s.delivery_fee, s.min_order,
         (s.is_featured and (s.featured_until is null or s.featured_until > now())) as is_featured,
         public.is_open_now(s) as open_now,
         case when p_lat is null or p_lng is null or s.lat is null or s.lng is null then null
              else 6371 * 2 * asin(sqrt(power(sin(radians(s.lat - p_lat) / 2), 2)
                   + cos(radians(p_lat)) * cos(radians(s.lat)) * power(sin(radians(s.lng - p_lng) / 2), 2)))
         end as distance_km
  from public.shops s
  join public.merchants m on m.id = s.merchant_id and m.status = 'approved'
  where s.status = 'approved'
    and (p_city_id is null or s.city_id = p_city_id)
    and (p_neighborhood_id is null or s.neighborhood_id = p_neighborhood_id)
    and (p_category_id is null or s.category_id = p_category_id)
    and (p_search is null or p_search = '' or s.name ilike '%' || p_search || '%'
         or s.name_en ilike '%' || p_search || '%' or s.description ilike '%' || p_search || '%')
  order by (s.is_featured and (s.featured_until is null or s.featured_until > now())) desc,
           public.is_open_now(s) desc,
           distance_km asc nulls last,
           s.rating_avg desc
  limit least(greatest(p_limit, 1), 200)
$$;

-- ===================== migrations/20261130000003_orders.sql =====================
-- =====================================================================
-- Migration 3: order creation, status workflow, smart escalation engine
-- =====================================================================

-- ---------------------------------------------------------------- transition rules
-- Single source of truth for which role may move an order between states.
create or replace function public.order_transition_allowed(
  p_from public.order_status, p_to public.order_status, p_role text, p_fulfillment public.fulfillment_type)
returns boolean language sql immutable as $$
  select case p_role
    when 'merchant' then
      (p_from in ('PENDING','ESCALATED') and p_to in ('ACCEPTED','REJECTED'))
      or (p_from = 'ACCEPTED'  and p_to in ('PREPARING','CANCELLED'))
      or (p_from = 'PREPARING' and p_to in ('READY','CANCELLED'))
      or (p_from = 'READY' and p_to = 'OUT_FOR_DELIVERY' and p_fulfillment = 'delivery')
      or (p_from = 'READY' and p_to = 'COMPLETED')
      or (p_from = 'OUT_FOR_DELIVERY' and p_to = 'COMPLETED')
    when 'customer' then p_from in ('PENDING','ESCALATED') and p_to = 'CANCELLED'
    -- support may cancel ONLY an unconfirmed order and ONLY at the customer's request
    when 'support'  then p_from in ('PENDING','ESCALATED') and p_to = 'CANCELLED'
    when 'admin'    then p_from not in ('COMPLETED','CANCELLED','REJECTED') and p_to = 'CANCELLED'
    when 'system'   then p_from = 'PENDING' and p_to = 'ESCALATED'
    else false
  end
$$;

-- Defence in depth: status can only change inside _change_order_status().
create or replace function public.tg_guard_order_status()
returns trigger language plpgsql as $$
begin
  if new.status is distinct from old.status then
    if coalesce(current_setting('souq.status_change', true), '') <> 'on' then
      raise exception 'ORDER_STATUS_DIRECT_UPDATE_FORBIDDEN' using errcode = '42501';
    end if;
  end if;
  -- monetary fields are immutable after creation
  if new.subtotal <> old.subtotal or new.total <> old.total or new.discount <> old.discount
     or new.delivery_fee <> old.delivery_fee or new.customer_id <> old.customer_id or new.shop_id <> old.shop_id then
    raise exception 'ORDER_IMMUTABLE_FIELDS' using errcode = '42501';
  end if;
  return new;
end $$;
create trigger orders_guard_status before update on public.orders
  for each row execute function public.tg_guard_order_status();

create or replace function public._order_activity(p_order uuid, p_event text, p_role text, p_details jsonb default '{}')
returns void language sql security definer set search_path = public as $$
  insert into public.order_activity(order_id, event, actor_id, actor_role, details)
  values (p_order, p_event, auth.uid(), p_role, coalesce(p_details, '{}'))
$$;

create or replace function public._status_label_ar(p public.order_status)
returns text language sql immutable as $$
  select case p
    when 'PENDING' then 'في انتظار رد المحل'
    when 'ESCALATED' then 'فريق المتابعة بيتواصل مع المحل'
    when 'ACCEPTED' then 'المحل قبل طلبك'
    when 'REJECTED' then 'المحل اعتذر عن الطلب'
    when 'PREPARING' then 'طلبك بيتجهز'
    when 'READY' then 'طلبك جاهز'
    when 'OUT_FOR_DELIVERY' then 'طلبك في الطريق'
    when 'COMPLETED' then 'تم تسليم الطلب'
    when 'CANCELLED' then 'تم إلغاء الطلب'
  end
$$;

-- ---------------------------------------------------------------- core state machine
create or replace function public._change_order_status(
  p_order uuid, p_to public.order_status, p_role text, p_note text default null)
returns public.orders language plpgsql security definer set search_path = public as $$
declare
  o public.orders;
  v_from public.order_status;
  v_merchant uuid;
  v_esc public.order_escalations;
begin
  select * into o from public.orders where id = p_order for update;
  if not found then raise exception 'ORDER_NOT_FOUND' using errcode = 'P0002'; end if;
  v_from := o.status;

  if v_from = p_to then
    raise exception 'ORDER_ALREADY_%', p_to using errcode = 'P0001';
  end if;
  if not public.order_transition_allowed(v_from, p_to, p_role, o.fulfillment) then
    raise exception 'INVALID_TRANSITION:%->%:%', v_from, p_to, p_role using errcode = 'P0001';
  end if;

  perform set_config('souq.status_change', 'on', true);
  update public.orders set
    status        = p_to,
    responded_at  = case when p_to in ('ACCEPTED','REJECTED') and responded_at is null then now() else responded_at end,
    accepted_at   = case when p_to = 'ACCEPTED' then now() else accepted_at end,
    escalated_at  = case when p_to = 'ESCALATED' then now() else escalated_at end,
    completed_at  = case when p_to = 'COMPLETED' then now() else completed_at end,
    cancelled_at  = case when p_to = 'CANCELLED' then now() else cancelled_at end,
    cancelled_by_role = case when p_to = 'CANCELLED' then p_role else cancelled_by_role end,
    cancel_reason = case when p_to = 'CANCELLED' then p_note else cancel_reason end,
    reject_reason = case when p_to = 'REJECTED' then p_note else reject_reason end
  where id = p_order
  returning * into o;
  perform set_config('souq.status_change', 'off', true);

  insert into public.order_status_history(order_id, from_status, to_status, actor_id, actor_role, note)
  values (p_order, v_from, p_to, auth.uid(), p_role, p_note);

  -- give reserved stock back
  if p_to in ('REJECTED', 'CANCELLED') then
    update public.inventory i set quantity = i.quantity + x.qty
      from (select product_id, sum(quantity) qty from public.order_items where order_id = p_order group by product_id) x
     where i.product_id = x.product_id and i.quantity is not null;
    if o.coupon_id is not null then
      update public.coupons set used_count = greatest(used_count - 1, 0) where id = o.coupon_id;
    end if;
  end if;

  -- close any open escalation once the order no longer waits for the merchant
  if p_to in ('ACCEPTED', 'REJECTED', 'CANCELLED') then
    update public.order_escalations set
      status = 'resolved', resolved_at = now(), lock_expires_at = null,
      resolution = case p_to when 'ACCEPTED' then 'merchant_accepted'
                             when 'REJECTED' then 'merchant_rejected'
                             else 'cancelled_by_' || p_role end
    where order_id = p_order and status <> 'resolved'
    returning * into v_esc;
    if v_esc.id is not null then
      update public.employee_assignments set released_at = now(), release_reason = 'order_resolved'
       where escalation_id = v_esc.id and released_at is null;
      if v_esc.assigned_to is not null then
        perform public._notify(v_esc.assigned_to, 'escalation_resolved',
          'تم حل الطلب #' || o.order_number, public._status_label_ar(p_to), p_order, 'normal',
          jsonb_build_object('status', p_to, 'title_en', 'Order #' || o.order_number || ' resolved'));
      end if;
    end if;
  end if;

  -- commission is earned only on completed orders
  if p_to = 'COMPLETED' and o.commission_rate > 0 then
    insert into public.commissions(order_id, shop_id, order_total, rate, amount)
    values (o.id, o.shop_id, o.subtotal - o.discount, o.commission_rate,
            round((o.subtotal - o.discount) * o.commission_rate, 2))
    on conflict (order_id) do nothing;
  end if;

  -- customer is told about every change (except the internal escalation, handled by the engine)
  if p_to <> 'ESCALATED' then
    perform public._notify(o.customer_id, 'order_status',
      'طلب #' || o.order_number || ': ' || public._status_label_ar(p_to),
      coalesce(p_note, ''), p_order, case when p_to in ('ACCEPTED','REJECTED','OUT_FOR_DELIVERY') then 'high' else 'normal' end,
      jsonb_build_object('status', p_to, 'title_en', 'Order #' || o.order_number || ': ' || p_to));
  end if;
  -- merchant is told when somebody else cancels
  if p_to = 'CANCELLED' and p_role <> 'merchant' then
    v_merchant := public.shop_owner(o.shop_id);
    perform public._notify(v_merchant, 'order_cancelled', 'تم إلغاء الطلب #' || o.order_number,
      coalesce(p_note, ''), p_order, 'high', jsonb_build_object('by', p_role, 'title_en', 'Order #' || o.order_number || ' cancelled'));
  end if;

  return o;
end $$;

-- ---------------------------------------------------------------- order placement
create or replace function public.place_order(
  p_shop_id uuid,
  p_items jsonb,                       -- [{"product_id": "...", "quantity": 2}, ...]
  p_fulfillment public.fulfillment_type,
  p_client_request_id uuid,
  p_delivery_address text default null,
  p_delivery_lat double precision default null,
  p_delivery_lng double precision default null,
  p_neighborhood_id bigint default null,
  p_notes text default null,
  p_coupon_code text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := public._require_user();
  v_profile public.profiles;
  v_shop public.shops;
  v_existing public.orders;
  v_order_id uuid;
  v_order_number bigint;
  v_subtotal numeric(10,2) := 0;
  v_discount numeric(10,2) := 0;
  v_fee numeric(10,2) := 0;
  v_coupon public.coupons;
  v_rate numeric(5,4) := 0;
  v_open_count int;
  v_max_open int := public.setting_num('orders', 'max_open_per_customer', 5)::int;
  r record;
begin
  if p_client_request_id is null then raise exception 'CLIENT_REQUEST_ID_REQUIRED'; end if;

  -- idempotency: a retried / double-clicked submission returns the original order
  select * into v_existing from public.orders where customer_id = v_uid and client_request_id = p_client_request_id;
  if found then
    return jsonb_build_object('id', v_existing.id, 'order_number', v_existing.order_number, 'duplicate', true);
  end if;

  select * into v_profile from public.profiles where id = v_uid;
  if coalesce(v_profile.phone, '') = '' then raise exception 'PROFILE_PHONE_REQUIRED'; end if;
  if coalesce(trim(v_profile.full_name), '') = '' then raise exception 'PROFILE_NAME_REQUIRED'; end if;

  select count(*) into v_open_count from public.orders
   where customer_id = v_uid and status in ('PENDING','ESCALATED');
  if v_open_count >= v_max_open then raise exception 'TOO_MANY_OPEN_ORDERS'; end if;

  select * into v_shop from public.shops where id = p_shop_id for share;
  if not found or v_shop.status <> 'approved'
     or not exists (select 1 from public.merchants where id = v_shop.merchant_id and status = 'approved') then
    raise exception 'SHOP_UNAVAILABLE';
  end if;
  if public.owns_shop(p_shop_id, v_uid) then raise exception 'CANNOT_ORDER_FROM_OWN_SHOP'; end if;
  if not public.is_open_now(v_shop) then raise exception 'SHOP_CLOSED'; end if;
  if p_fulfillment = 'delivery' and not v_shop.offers_delivery then raise exception 'DELIVERY_NOT_OFFERED'; end if;
  if p_fulfillment = 'pickup' and not v_shop.offers_pickup then raise exception 'PICKUP_NOT_OFFERED'; end if;
  if p_fulfillment = 'delivery' and coalesce(trim(p_delivery_address), '') = '' then raise exception 'DELIVERY_ADDRESS_REQUIRED'; end if;

  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then raise exception 'CART_EMPTY'; end if;
  if jsonb_array_length(p_items) > 50 then raise exception 'CART_TOO_LARGE'; end if;

  -- normalise items (merge duplicates), lock products + inventory, price from the DB only
  create temporary table if not exists _cart (product_id uuid primary key, quantity int, name text, price numeric(10,2)) on commit drop;
  truncate _cart;
  insert into _cart(product_id, quantity)
  select (e ->> 'product_id')::uuid, sum((e ->> 'quantity')::int)
    from jsonb_array_elements(p_items) e group by 1;
  if exists (select 1 from _cart where quantity is null or quantity < 1 or quantity > 999) then
    raise exception 'INVALID_QUANTITY';
  end if;

  -- lock rows in a stable order to avoid deadlocks between concurrent orders
  perform 1 from public.products where id in (select product_id from _cart) order by id for update;
  perform 1 from public.inventory where product_id in (select product_id from _cart) order by product_id for update;
  for r in
    select c.product_id, c.quantity, p.name, p.price, p.is_available, p.is_deleted, p.shop_id, i.quantity as stock
      from _cart c
      left join public.products p on p.id = c.product_id
      left join public.inventory i on i.product_id = c.product_id
     order by c.product_id
  loop
    if r.shop_id is null or r.shop_id <> p_shop_id or r.is_deleted then
      raise exception 'PRODUCT_NOT_IN_SHOP:%', r.product_id;
    end if;
    if not r.is_available then raise exception 'PRODUCT_UNAVAILABLE:%', r.name; end if;
    if r.stock is not null and r.stock < r.quantity then
      raise exception 'INSUFFICIENT_STOCK:%:%', r.name, r.stock;
    end if;
    update _cart set name = r.name, price = r.price where product_id = r.product_id;
    v_subtotal := v_subtotal + r.price * r.quantity;
  end loop;

  if v_subtotal < v_shop.min_order then raise exception 'BELOW_MIN_ORDER:%', v_shop.min_order; end if;
  if p_fulfillment = 'delivery' then v_fee := v_shop.delivery_fee; end if;

  -- coupon (shop coupon or platform-wide coupon)
  if coalesce(trim(p_coupon_code), '') <> '' then
    select * into v_coupon from public.coupons
     where code = upper(trim(p_coupon_code)) and is_active
       and (shop_id = p_shop_id or shop_id is null)
       and starts_at <= now() and (ends_at is null or ends_at > now())
     order by shop_id nulls last limit 1
     for update;
    if not found then raise exception 'COUPON_INVALID'; end if;
    if v_coupon.usage_limit is not null and v_coupon.used_count >= v_coupon.usage_limit then raise exception 'COUPON_EXHAUSTED'; end if;
    if v_subtotal < v_coupon.min_order then raise exception 'COUPON_MIN_ORDER:%', v_coupon.min_order; end if;
    if (select count(*) from public.orders where customer_id = v_uid and coupon_id = v_coupon.id
          and status not in ('CANCELLED','REJECTED')) >= v_coupon.per_customer_limit then
      raise exception 'COUPON_ALREADY_USED';
    end if;
    v_discount := case v_coupon.discount_type when 'percent' then round(v_subtotal * v_coupon.value / 100, 2) else v_coupon.value end;
    if v_coupon.max_discount is not null then v_discount := least(v_discount, v_coupon.max_discount); end if;
    v_discount := least(v_discount, v_subtotal);
    update public.coupons set used_count = used_count + 1 where id = v_coupon.id;
  end if;

  if coalesce((public.setting('commission') ->> 'enabled')::boolean, false) then
    v_rate := coalesce(v_shop.commission_rate, public.setting_num('commission', 'default_rate', 0));
  end if;

  insert into public.orders(client_request_id, customer_id, shop_id, fulfillment,
      subtotal, discount, delivery_fee, total, coupon_id, commission_rate,
      customer_name, customer_phone, delivery_address, delivery_lat, delivery_lng, neighborhood_id, notes,
      merchant_notified_at)
  values (p_client_request_id, v_uid, p_shop_id, p_fulfillment,
      v_subtotal, v_discount, v_fee, v_subtotal - v_discount + v_fee, v_coupon.id, v_rate,
      v_profile.full_name, v_profile.phone,
      case when p_fulfillment = 'delivery' then trim(p_delivery_address) end,
      p_delivery_lat, p_delivery_lng, coalesce(p_neighborhood_id, v_profile.neighborhood_id),
      nullif(trim(p_notes), ''), now())
  on conflict (customer_id, client_request_id) do nothing
  returning id, order_number into v_order_id, v_order_number;

  if v_order_id is null then   -- lost a race with an identical concurrent request
    select * into v_existing from public.orders where customer_id = v_uid and client_request_id = p_client_request_id;
    return jsonb_build_object('id', v_existing.id, 'order_number', v_existing.order_number, 'duplicate', true);
  end if;

  insert into public.order_items(order_id, product_id, product_name, unit_price, quantity, line_total)
  select v_order_id, product_id, name, price, quantity, price * quantity from _cart;

  update public.inventory i set quantity = i.quantity - c.quantity
    from _cart c where i.product_id = c.product_id and i.quantity is not null;

  insert into public.order_status_history(order_id, from_status, to_status, actor_id, actor_role, note)
  values (v_order_id, null, 'PENDING', v_uid, 'customer', null);
  perform public._order_activity(v_order_id, 'order_created', 'customer',
    jsonb_build_object('total', v_subtotal - v_discount + v_fee, 'items', (select count(*) from _cart)));

  -- STEP 2 + 4: the merchant is notified immediately (realtime + sound in the dashboard)
  perform public._notify(public.shop_owner(p_shop_id), 'new_order',
    'طلب جديد #' || v_order_number,
    'إجمالي ' || (v_subtotal - v_discount + v_fee) || ' ج.م — من فضلك اقبل أو ارفض الطلب',
    v_order_id, 'critical',
    jsonb_build_object('title_en', 'New order #' || v_order_number));
  perform public._order_activity(v_order_id, 'merchant_notified', 'system', '{}');

  perform public._notify(v_uid, 'order_placed', 'تم إرسال طلبك #' || v_order_number,
    'الطلب وصل للمحل وفي انتظار تأكيده', v_order_id, 'normal',
    jsonb_build_object('title_en', 'Order #' || v_order_number || ' sent'));

  return jsonb_build_object('id', v_order_id, 'order_number', v_order_number, 'duplicate', false);
end $$;

-- ---------------------------------------------------------------- role-specific actions
create or replace function public.merchant_respond_order(p_order uuid, p_accept boolean, p_reason text default null)
returns public.orders language plpgsql security definer set search_path = public as $$
declare v_uid uuid := public._require_user(); o public.orders;
begin
  select * into o from public.orders where id = p_order;
  if not found or not public.owns_shop(o.shop_id, v_uid) then raise exception 'ORDER_NOT_FOUND' using errcode = 'P0002'; end if;
  if not p_accept and coalesce(trim(p_reason), '') = '' then raise exception 'REJECT_REASON_REQUIRED'; end if;
  o := public._change_order_status(p_order, case when p_accept then 'ACCEPTED' else 'REJECTED' end::public.order_status,
                                   'merchant', nullif(trim(p_reason), ''));
  perform public._order_activity(p_order, case when p_accept then 'merchant_accepted' else 'merchant_rejected' end, 'merchant',
    jsonb_build_object('response_seconds', round(extract(epoch from (o.responded_at - o.created_at)))));
  return o;
end $$;

create or replace function public.merchant_update_order_status(p_order uuid, p_status public.order_status, p_note text default null)
returns public.orders language plpgsql security definer set search_path = public as $$
declare v_uid uuid := public._require_user(); o public.orders;
begin
  select * into o from public.orders where id = p_order;
  if not found or not public.owns_shop(o.shop_id, v_uid) then raise exception 'ORDER_NOT_FOUND' using errcode = 'P0002'; end if;
  if p_status in ('ACCEPTED','REJECTED') then
    return public.merchant_respond_order(p_order, p_status = 'ACCEPTED', p_note);
  end if;
  if p_status = 'CANCELLED' and coalesce(trim(p_note), '') = '' then raise exception 'CANCEL_REASON_REQUIRED'; end if;
  return public._change_order_status(p_order, p_status, 'merchant', nullif(trim(p_note), ''));
end $$;

create or replace function public.customer_cancel_order(p_order uuid, p_reason text default null)
returns public.orders language plpgsql security definer set search_path = public as $$
declare v_uid uuid := public._require_user(); o public.orders;
begin
  select * into o from public.orders where id = p_order;
  if not found or o.customer_id <> v_uid then raise exception 'ORDER_NOT_FOUND' using errcode = 'P0002'; end if;
  if o.status not in ('PENDING','ESCALATED') then raise exception 'ORDER_ALREADY_CONFIRMED_CANNOT_CANCEL'; end if;
  return public._change_order_status(p_order, 'CANCELLED', 'customer', coalesce(nullif(trim(p_reason), ''), 'ألغاه العميل'));
end $$;

-- ---------------------------------------------------------------- smart escalation engine
-- Called every few seconds by pg_cron (see migration 5). Idempotent and safe
-- to call concurrently: rows are claimed with FOR UPDATE SKIP LOCKED and
-- every step is recorded with its own timestamp, so nothing fires twice.
-- All timing uses the database clock; no browser countdown is involved.
create or replace function public.process_order_timers()
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_reminder int := public.setting_num('order_timers', 'reminder_seconds', 30)::int;
  v_escalate int := public.setting_num('order_timers', 'escalation_seconds', 60)::int;
  v_supervisor int := public.setting_num('order_timers', 'supervisor_seconds', 180)::int;
  v_n_rem int := 0; v_n_esc int := 0; v_n_sup int := 0; v_n_locks int := 0;
  o record; v_shop public.shops;
begin
  -- 30 s: reminder to merchant
  for o in
    select * from public.orders
     where status = 'PENDING' and reminder_sent_at is null
       and created_at <= now() - make_interval(secs => v_reminder)
       and created_at >  now() - make_interval(secs => v_escalate)
     for update skip locked
  loop
    update public.orders set reminder_sent_at = now() where id = o.id;
    perform public._notify(public.shop_owner(o.shop_id), 'order_reminder',
      'تذكير: الطلب #' || o.order_number || ' مستني ردك',
      'لو مفيش رد خلال ' || (v_escalate - v_reminder) || ' ثانية هيتحول لفريق المتابعة',
      o.id, 'critical', jsonb_build_object('title_en', 'Reminder: order #' || o.order_number || ' is waiting'));
    perform public._order_activity(o.id, 'merchant_reminder_sent', 'system',
      jsonb_build_object('after_seconds', v_reminder));
    v_n_rem := v_n_rem + 1;
  end loop;

  -- 60 s: escalate to the Order Control Center
  for o in
    select * from public.orders
     where status = 'PENDING' and created_at <= now() - make_interval(secs => v_escalate)
     for update skip locked
  loop
    perform public._change_order_status(o.id, 'ESCALATED', 'system',
      'لا يوجد رد من المحل خلال ' || v_escalate || ' ثانية');
    insert into public.order_escalations(order_id, escalated_at) values (o.id, now())
      on conflict (order_id) do nothing;
    select * into v_shop from public.shops where id = o.shop_id;
    perform public._notify_support(false, 'order_escalated',
      'طلب متأخر #' || o.order_number || ' — ' || v_shop.name,
      'المحل لم يرد. اتصل بالمحل: ' || v_shop.phone, o.id, 'critical',
      jsonb_build_object('title_en', 'Escalated order #' || o.order_number));
    -- the customer is informed about the delay automatically
    update public.orders set customer_delay_notified_at = now() where id = o.id;
    perform public._notify(o.customer_id, 'order_delayed',
      'طلبك #' || o.order_number || ' متأخر شوية',
      'المحل لسه مأكدش الطلب، وفريق المتابعة بيتواصل معاه دلوقتي. تقدر تلغي الطلب لو حابب.',
      o.id, 'high', jsonb_build_object('title_en', 'Your order #' || o.order_number || ' is delayed'));
    perform public._notify(public.shop_owner(o.shop_id), 'order_escalated_merchant',
      'الطلب #' || o.order_number || ' اتحول لفريق المتابعة',
      'لسه تقدر تقبل أو ترفض الطلب من لوحة التحكم', o.id, 'critical',
      jsonb_build_object('title_en', 'Order #' || o.order_number || ' escalated'));
    perform public._order_activity(o.id, 'escalated_to_support', 'system', jsonb_build_object('after_seconds', v_escalate));
    perform public._order_activity(o.id, 'customer_delay_notified', 'system', '{}');
    v_n_esc := v_n_esc + 1;
  end loop;

  -- 3 min: notify supervisors if still unresolved
  for o in
    select ord.* from public.orders ord
     where ord.status = 'ESCALATED' and ord.supervisor_notified_at is null
       and ord.created_at <= now() - make_interval(secs => v_supervisor)
     for update skip locked
  loop
    update public.orders set supervisor_notified_at = now() where id = o.id;
    update public.order_escalations set level = 'supervisor', supervisor_notified_at = now() where order_id = o.id;
    perform public._notify_support(true, 'order_supervisor_alert',
      'تنبيه مشرف: الطلب #' || o.order_number || ' بدون حل',
      'مر أكثر من ' || (v_supervisor / 60.0)::numeric(5,1) || ' دقيقة بدون رد من المحل', o.id, 'critical',
      jsonb_build_object('title_en', 'Supervisor alert: order #' || o.order_number));
    perform public._order_activity(o.id, 'supervisor_notified', 'system', jsonb_build_object('after_seconds', v_supervisor));
    v_n_sup := v_n_sup + 1;
  end loop;

  -- expired handling locks are released so another employee can pick the order up
  with expired as (
    update public.order_escalations set assigned_to = null, lock_expires_at = null, status = 'open'
     where status = 'in_progress' and lock_expires_at < now()
    returning id, order_id)
  , closed as (
    update public.employee_assignments a set released_at = now(), release_reason = 'lock_expired'
      from expired e where a.escalation_id = e.id and a.released_at is null
    returning a.order_id)
  select count(*) into v_n_locks from expired;

  return jsonb_build_object('reminders', v_n_rem, 'escalated', v_n_esc,
                            'supervisor_alerts', v_n_sup, 'locks_released', v_n_locks, 'at', now());
end $$;

-- housekeeping: subscriptions, featured placements, sponsored products
create or replace function public.process_housekeeping()
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_subs int; v_feat int; v_spon int;
begin
  update public.subscriptions set status = 'expired' where status = 'active' and ends_at is not null and ends_at < now();
  get diagnostics v_subs = row_count;
  update public.shops set is_featured = false where is_featured and featured_until is not null and featured_until < now();
  get diagnostics v_feat = row_count;
  update public.products set is_sponsored = false where is_sponsored and sponsored_until is not null and sponsored_until < now();
  get diagnostics v_spon = row_count;
  return jsonb_build_object('subscriptions_expired', v_subs, 'featured_expired', v_feat, 'sponsored_expired', v_spon);
end $$;

-- ---------------------------------------------------------------- reviews
create or replace function public.submit_review(p_order uuid, p_rating int, p_comment text default null)
returns public.reviews language plpgsql security definer set search_path = public as $$
declare v_uid uuid := public._require_user(); o public.orders; r public.reviews;
begin
  select * into o from public.orders where id = p_order;
  if not found or o.customer_id <> v_uid then raise exception 'ORDER_NOT_FOUND' using errcode = 'P0002'; end if;
  if o.status <> 'COMPLETED' then raise exception 'REVIEW_ONLY_COMPLETED_ORDERS'; end if;
  if p_rating not between 1 and 5 then raise exception 'INVALID_RATING'; end if;
  insert into public.reviews(shop_id, order_id, customer_id, customer_name, rating, comment)
  values (o.shop_id, o.id, v_uid, split_part(o.customer_name, ' ', 1), p_rating, nullif(trim(p_comment), ''))
  on conflict (order_id) do update set rating = excluded.rating, comment = excluded.comment, created_at = now()
  returning * into r;
  perform public._notify(public.shop_owner(o.shop_id), 'new_review', 'تقييم جديد ' || p_rating || '/5',
    coalesce(left(p_comment, 140), ''), o.id, 'normal', jsonb_build_object('title_en', 'New review ' || p_rating || '/5'));
  return r;
end $$;

create or replace function public.merchant_reply_review(p_review uuid, p_reply text)
returns public.reviews language plpgsql security definer set search_path = public as $$
declare v_uid uuid := public._require_user(); r public.reviews;
begin
  select * into r from public.reviews where id = p_review;
  if not found or not public.owns_shop(r.shop_id, v_uid) then raise exception 'REVIEW_NOT_FOUND' using errcode = 'P0002'; end if;
  update public.reviews set merchant_reply = nullif(trim(p_reply), ''), replied_at = now() where id = p_review returning * into r;
  return r;
end $$;

-- ===================== migrations/20261130000004_followup_admin.sql =====================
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

-- ===================== migrations/20261130000005_security_rls.sql =====================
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

-- ===================== migrations/20261201000006_social_feed.sql =====================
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

-- ===================== migrations/20261201000007_restaurant_menu.sql =====================
-- =====================================================================
-- Migration 7: restaurant-ready menus
--   * menu sections (مشويات / سندوتشات / مشروبات ...)
--   * product option groups: sizes (choose one) and add-ons (choose many)
--   * preparation time (shop default + per order estimate)
--   * merchant emergency phone (visible to staff only)
-- =====================================================================

-- ---------------------------------------------------------------- menu sections
create table if not exists public.menu_sections (
  id          uuid primary key default gen_random_uuid(),
  shop_id     uuid not null references public.shops(id) on delete cascade,
  name        text not null check (char_length(name) between 1 and 60),
  name_en     text,
  sort_order  int not null default 0,
  created_at  timestamptz not null default now()
);
create index if not exists menu_sections_shop_idx on public.menu_sections(shop_id, sort_order);
alter table public.products add column if not exists section_id uuid references public.menu_sections(id) on delete set null;

-- ---------------------------------------------------------------- options (sizes / add-ons)
create table if not exists public.product_option_groups (
  id          uuid primary key default gen_random_uuid(),
  product_id  uuid not null references public.products(id) on delete cascade,
  name        text not null check (char_length(name) between 1 and 60),   -- e.g. الحجم / إضافات
  name_en     text,
  type        text not null default 'single' check (type in ('single', 'multi')),
  required    boolean not null default false,
  max_select  int check (max_select is null or max_select >= 1),
  sort_order  int not null default 0,
  created_at  timestamptz not null default now()
);
create index if not exists option_groups_product_idx on public.product_option_groups(product_id, sort_order);

create table if not exists public.product_options (
  id           uuid primary key default gen_random_uuid(),
  group_id     uuid not null references public.product_option_groups(id) on delete cascade,
  name         text not null check (char_length(name) between 1 and 60),  -- e.g. كبير / جبنة إضافية
  name_en      text,
  price_delta  numeric(10,2) not null default 0 check (price_delta >= 0),
  is_available boolean not null default true,
  sort_order   int not null default 0
);
create index if not exists options_group_idx on public.product_options(group_id, sort_order);

alter table public.order_items add column if not exists options jsonb not null default '[]'::jsonb;
alter table public.order_items add column if not exists options_text text;

-- ---------------------------------------------------------------- prep time & emergency phone
alter table public.shops add column if not exists prep_minutes int check (prep_minutes is null or prep_minutes between 5 and 240);
alter table public.orders add column if not exists prep_minutes int check (prep_minutes is null or prep_minutes between 5 and 240);
alter table public.orders add column if not exists estimated_ready_at timestamptz;
alter table public.merchants add column if not exists backup_phone text check (backup_phone is null or backup_phone ~ '^\+?[0-9]{8,15}$');

-- ---------------------------------------------------------------- order placement (now with options)
create or replace function public.place_order(
  p_shop_id uuid,
  p_items jsonb,                       -- [{"product_id": "...", "quantity": 2, "options": ["<option id>", ...]}, ...]
  p_fulfillment public.fulfillment_type,
  p_client_request_id uuid,
  p_delivery_address text default null,
  p_delivery_lat double precision default null,
  p_delivery_lng double precision default null,
  p_neighborhood_id bigint default null,
  p_notes text default null,
  p_coupon_code text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := public._require_user();
  v_profile public.profiles;
  v_shop public.shops;
  v_existing public.orders;
  v_order_id uuid;
  v_order_number bigint;
  v_subtotal numeric(10,2) := 0;
  v_discount numeric(10,2) := 0;
  v_fee numeric(10,2) := 0;
  v_coupon public.coupons;
  v_rate numeric(5,4) := 0;
  v_open_count int;
  v_max_open int := public.setting_num('orders', 'max_open_per_customer', 5)::int;
  r record; g record;
  v_cnt int; v_bad int;
begin
  if p_client_request_id is null then raise exception 'CLIENT_REQUEST_ID_REQUIRED'; end if;

  select * into v_existing from public.orders where customer_id = v_uid and client_request_id = p_client_request_id;
  if found then
    return jsonb_build_object('id', v_existing.id, 'order_number', v_existing.order_number, 'duplicate', true);
  end if;

  select * into v_profile from public.profiles where id = v_uid;
  if coalesce(v_profile.phone, '') = '' then raise exception 'PROFILE_PHONE_REQUIRED'; end if;
  if coalesce(trim(v_profile.full_name), '') = '' then raise exception 'PROFILE_NAME_REQUIRED'; end if;

  select count(*) into v_open_count from public.orders where customer_id = v_uid and status in ('PENDING','ESCALATED');
  if v_open_count >= v_max_open then raise exception 'TOO_MANY_OPEN_ORDERS'; end if;

  select * into v_shop from public.shops where id = p_shop_id for share;
  if not found or v_shop.status <> 'approved'
     or not exists (select 1 from public.merchants where id = v_shop.merchant_id and status = 'approved') then
    raise exception 'SHOP_UNAVAILABLE';
  end if;
  if public.owns_shop(p_shop_id, v_uid) then raise exception 'CANNOT_ORDER_FROM_OWN_SHOP'; end if;
  if not public.is_open_now(v_shop) then raise exception 'SHOP_CLOSED'; end if;
  if p_fulfillment = 'delivery' and not v_shop.offers_delivery then raise exception 'DELIVERY_NOT_OFFERED'; end if;
  if p_fulfillment = 'pickup' and not v_shop.offers_pickup then raise exception 'PICKUP_NOT_OFFERED'; end if;
  if p_fulfillment = 'delivery' and coalesce(trim(p_delivery_address), '') = '' then raise exception 'DELIVERY_ADDRESS_REQUIRED'; end if;

  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then raise exception 'CART_EMPTY'; end if;
  if jsonb_array_length(p_items) > 50 then raise exception 'CART_TOO_LARGE'; end if;

  -- one line per (product, chosen options) combination
  create temporary table if not exists _cart2 (
    line_key text primary key, product_id uuid, quantity int, option_ids uuid[],
    name text, unit_price numeric(10,2), options jsonb, options_text text) on commit drop;
  truncate _cart2;
  insert into _cart2(line_key, product_id, quantity, option_ids)
  select x.pid::text || ':' || coalesce(array_to_string(x.opts, ','), ''), x.pid, sum(x.qty), x.opts
    from (select (e ->> 'product_id')::uuid as pid, (e ->> 'quantity')::int as qty,
                 (select coalesce(array_agg(distinct o::uuid order by o::uuid), '{}')
                    from jsonb_array_elements_text(coalesce(e -> 'options', '[]'::jsonb)) o) as opts
            from jsonb_array_elements(p_items) e) x
   group by x.pid, x.opts;
  if exists (select 1 from _cart2 where quantity is null or quantity < 1 or quantity > 999) then
    raise exception 'INVALID_QUANTITY';
  end if;

  perform 1 from public.products where id in (select product_id from _cart2) order by id for update;
  perform 1 from public.inventory where product_id in (select product_id from _cart2) order by product_id for update;

  for r in
    select c.line_key, c.product_id, c.option_ids, p.name, p.price, p.is_available, p.is_deleted, p.shop_id
      from _cart2 c left join public.products p on p.id = c.product_id order by c.line_key
  loop
    if r.shop_id is null or r.shop_id <> p_shop_id or r.is_deleted then raise exception 'PRODUCT_NOT_IN_SHOP:%', r.product_id; end if;
    if not r.is_available then raise exception 'PRODUCT_UNAVAILABLE:%', r.name; end if;

    -- every chosen option must belong to this product and be available
    select count(*) into v_bad from unnest(r.option_ids) oid
     where not exists (select 1 from public.product_options o join public.product_option_groups g2 on g2.id = o.group_id
                        where o.id = oid and g2.product_id = r.product_id and o.is_available);
    if v_bad > 0 then raise exception 'OPTION_INVALID:%', r.name; end if;
    -- group rules: required / single / max
    for g in select * from public.product_option_groups where product_id = r.product_id loop
      select count(*) into v_cnt from public.product_options o where o.group_id = g.id and o.id = any(r.option_ids);
      if g.required and v_cnt = 0 then raise exception 'OPTION_REQUIRED:% – %', r.name, g.name; end if;
      if g.type = 'single' and v_cnt > 1 then raise exception 'OPTION_SINGLE:% – %', r.name, g.name; end if;
      if g.max_select is not null and v_cnt > g.max_select then raise exception 'OPTION_MAX:% – %', r.name, g.name; end if;
    end loop;

    update _cart2 c set
      name = r.name,
      unit_price = r.price + coalesce((select sum(o.price_delta) from public.product_options o where o.id = any(r.option_ids)), 0),
      options = coalesce((select jsonb_agg(jsonb_build_object('id', o.id, 'group', g2.name, 'name', o.name, 'price', o.price_delta) order by g2.sort_order, o.sort_order)
                            from public.product_options o join public.product_option_groups g2 on g2.id = o.group_id
                           where o.id = any(r.option_ids)), '[]'::jsonb),
      options_text = (select string_agg(o.name, '، ' order by g2.sort_order, o.sort_order)
                        from public.product_options o join public.product_option_groups g2 on g2.id = o.group_id where o.id = any(r.option_ids))
     where c.line_key = r.line_key;
  end loop;

  -- stock is per product (all option combinations together)
  for r in select c.product_id, sum(c.quantity) qty, max(c.name) name, i.quantity stock
             from _cart2 c join public.inventory i on i.product_id = c.product_id group by c.product_id, i.quantity loop
    if r.stock is not null and r.stock < r.qty then raise exception 'INSUFFICIENT_STOCK:%:%', r.name, r.stock; end if;
  end loop;

  select coalesce(sum(unit_price * quantity), 0) into v_subtotal from _cart2;
  if v_subtotal < v_shop.min_order then raise exception 'BELOW_MIN_ORDER:%', v_shop.min_order; end if;
  if p_fulfillment = 'delivery' then v_fee := v_shop.delivery_fee; end if;

  if coalesce(trim(p_coupon_code), '') <> '' then
    select * into v_coupon from public.coupons
     where code = upper(trim(p_coupon_code)) and is_active and (shop_id = p_shop_id or shop_id is null)
       and starts_at <= now() and (ends_at is null or ends_at > now())
     order by shop_id nulls last limit 1 for update;
    if not found then raise exception 'COUPON_INVALID'; end if;
    if v_coupon.usage_limit is not null and v_coupon.used_count >= v_coupon.usage_limit then raise exception 'COUPON_EXHAUSTED'; end if;
    if v_subtotal < v_coupon.min_order then raise exception 'COUPON_MIN_ORDER:%', v_coupon.min_order; end if;
    if (select count(*) from public.orders where customer_id = v_uid and coupon_id = v_coupon.id
          and status not in ('CANCELLED','REJECTED')) >= v_coupon.per_customer_limit then
      raise exception 'COUPON_ALREADY_USED';
    end if;
    v_discount := case v_coupon.discount_type when 'percent' then round(v_subtotal * v_coupon.value / 100, 2) else v_coupon.value end;
    if v_coupon.max_discount is not null then v_discount := least(v_discount, v_coupon.max_discount); end if;
    v_discount := least(v_discount, v_subtotal);
    update public.coupons set used_count = used_count + 1 where id = v_coupon.id;
  end if;

  if coalesce((public.setting('commission') ->> 'enabled')::boolean, false) then
    v_rate := coalesce(v_shop.commission_rate, public.setting_num('commission', 'default_rate', 0));
  end if;

  insert into public.orders(client_request_id, customer_id, shop_id, fulfillment,
      subtotal, discount, delivery_fee, total, coupon_id, commission_rate,
      customer_name, customer_phone, delivery_address, delivery_lat, delivery_lng, neighborhood_id, notes,
      merchant_notified_at, prep_minutes)
  values (p_client_request_id, v_uid, p_shop_id, p_fulfillment,
      v_subtotal, v_discount, v_fee, v_subtotal - v_discount + v_fee, v_coupon.id, v_rate,
      v_profile.full_name, v_profile.phone,
      case when p_fulfillment = 'delivery' then trim(p_delivery_address) end,
      p_delivery_lat, p_delivery_lng, coalesce(p_neighborhood_id, v_profile.neighborhood_id),
      nullif(trim(p_notes), ''), now(), v_shop.prep_minutes)
  on conflict (customer_id, client_request_id) do nothing
  returning id, order_number into v_order_id, v_order_number;

  if v_order_id is null then
    select * into v_existing from public.orders where customer_id = v_uid and client_request_id = p_client_request_id;
    return jsonb_build_object('id', v_existing.id, 'order_number', v_existing.order_number, 'duplicate', true);
  end if;

  insert into public.order_items(order_id, product_id, product_name, unit_price, quantity, line_total, options, options_text)
  select v_order_id, product_id, name, unit_price, quantity, unit_price * quantity, options, options_text from _cart2 order by line_key;

  update public.inventory i set quantity = i.quantity - c.qty
    from (select product_id, sum(quantity) qty from _cart2 group by product_id) c
   where i.product_id = c.product_id and i.quantity is not null;

  insert into public.order_status_history(order_id, from_status, to_status, actor_id, actor_role, note)
  values (v_order_id, null, 'PENDING', v_uid, 'customer', null);
  perform public._order_activity(v_order_id, 'order_created', 'customer',
    jsonb_build_object('total', v_subtotal - v_discount + v_fee, 'items', (select count(*) from _cart2)));

  perform public._notify(public.shop_owner(p_shop_id), 'new_order', 'طلب جديد #' || v_order_number,
    'إجمالي ' || (v_subtotal - v_discount + v_fee) || ' ج.م — من فضلك اقبل أو ارفض الطلب',
    v_order_id, 'critical', jsonb_build_object('title_en', 'New order #' || v_order_number));
  perform public._order_activity(v_order_id, 'merchant_notified', 'system', '{}');
  perform public._notify(v_uid, 'order_placed', 'تم إرسال طلبك #' || v_order_number,
    'الطلب وصل للمحل وفي انتظار تأكيده', v_order_id, 'normal',
    jsonb_build_object('title_en', 'Order #' || v_order_number || ' sent'));

  return jsonb_build_object('id', v_order_id, 'order_number', v_order_number, 'duplicate', false);
end $$;

-- ---------------------------------------------------------------- accept with a preparation estimate
drop function if exists public.merchant_respond_order(uuid, boolean, text);
create or replace function public.merchant_respond_order(p_order uuid, p_accept boolean, p_reason text default null, p_prep_minutes int default null)
returns public.orders language plpgsql security definer set search_path = public as $$
declare v_uid uuid := public._require_user(); o public.orders; v_prep int;
begin
  select * into o from public.orders where id = p_order;
  if not found or not public.owns_shop(o.shop_id, v_uid) then raise exception 'ORDER_NOT_FOUND' using errcode = 'P0002'; end if;
  if not p_accept and coalesce(trim(p_reason), '') = '' then raise exception 'REJECT_REASON_REQUIRED'; end if;
  if p_prep_minutes is not null and p_prep_minutes not between 5 and 240 then raise exception 'INVALID_PREP_TIME'; end if;
  o := public._change_order_status(p_order, case when p_accept then 'ACCEPTED' else 'REJECTED' end::public.order_status,
                                   'merchant', nullif(trim(p_reason), ''));
  if p_accept then
    v_prep := coalesce(p_prep_minutes, o.prep_minutes);
    if v_prep is not null then
      update public.orders set prep_minutes = v_prep, estimated_ready_at = now() + make_interval(mins => v_prep)
       where id = p_order returning * into o;
      perform public._notify(o.customer_id, 'order_eta', 'طلبك #' || o.order_number || ' هيجهز خلال حوالي ' || v_prep || ' دقيقة',
        '', p_order, 'normal', jsonb_build_object('title_en', 'Order #' || o.order_number || ' ready in ~' || v_prep || ' min'));
    end if;
  end if;
  perform public._order_activity(p_order, case when p_accept then 'merchant_accepted' else 'merchant_rejected' end, 'merchant',
    jsonb_build_object('response_seconds', round(extract(epoch from (o.responded_at - o.created_at))), 'prep_minutes', v_prep));
  return o;
end $$;

create or replace function public.merchant_update_order_status(p_order uuid, p_status public.order_status, p_note text default null)
returns public.orders language plpgsql security definer set search_path = public as $$
declare v_uid uuid := public._require_user(); o public.orders;
begin
  select * into o from public.orders where id = p_order;
  if not found or not public.owns_shop(o.shop_id, v_uid) then raise exception 'ORDER_NOT_FOUND' using errcode = 'P0002'; end if;
  if p_status in ('ACCEPTED','REJECTED') then
    return public.merchant_respond_order(p_order, p_status = 'ACCEPTED', p_note, null);
  end if;
  if p_status = 'CANCELLED' and coalesce(trim(p_note), '') = '' then raise exception 'CANCEL_REASON_REQUIRED'; end if;
  return public._change_order_status(p_order, p_status, 'merchant', nullif(trim(p_note), ''));
end $$;

-- staff see the emergency number in the control center
create or replace function public.control_center_order(p_order uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v jsonb;
begin
  perform public._require_support();
  select jsonb_build_object(
    'order', to_jsonb(o),
    'shop', jsonb_build_object('id', s.id, 'name', s.name, 'phone', s.phone, 'whatsapp', s.whatsapp, 'address', s.address,
                               'owner_name', m.owner_name, 'owner_phone', m.phone, 'backup_phone', m.backup_phone,
                               'is_open', s.is_open, 'open_now', public.is_open_now(s)),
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

-- the control-center queue summary shows the chosen options too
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
         (select string_agg(oi.quantity || '× ' || oi.product_name || coalesce(' (' || oi.options_text || ')', ''), '، ' order by oi.id)
            from public.order_items oi where oi.order_id = o.id),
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

-- ---------------------------------------------------------------- RLS
alter table public.menu_sections enable row level security;
alter table public.product_option_groups enable row level security;
alter table public.product_options enable row level security;

drop policy if exists menu_sections_read on public.menu_sections;
create policy menu_sections_read on public.menu_sections for select
  using (exists (select 1 from public.shops s where s.id = shop_id and s.status = 'approved') or public.owns_shop(shop_id) or public.is_admin());
drop policy if exists menu_sections_write on public.menu_sections;
create policy menu_sections_write on public.menu_sections for all
  using (public.owns_shop(shop_id) or public.is_admin()) with check (public.owns_shop(shop_id) or public.is_admin());

drop policy if exists option_groups_read on public.product_option_groups;
create policy option_groups_read on public.product_option_groups for select using (true);
drop policy if exists option_groups_write on public.product_option_groups;
create policy option_groups_write on public.product_option_groups for all
  using (exists (select 1 from public.products p where p.id = product_id and (public.owns_shop(p.shop_id) or public.is_admin())))
  with check (exists (select 1 from public.products p where p.id = product_id and (public.owns_shop(p.shop_id) or public.is_admin())));

drop policy if exists options_read on public.product_options;
create policy options_read on public.product_options for select using (true);
drop policy if exists options_write on public.product_options;
create policy options_write on public.product_options for all
  using (exists (select 1 from public.product_option_groups g join public.products p on p.id = g.product_id
                  where g.id = group_id and (public.owns_shop(p.shop_id) or public.is_admin())))
  with check (exists (select 1 from public.product_option_groups g join public.products p on p.id = g.product_id
                  where g.id = group_id and (public.owns_shop(p.shop_id) or public.is_admin())));

-- a product's section must belong to the same shop
create or replace function public.tg_product_section_check()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.section_id is not null and not exists (select 1 from public.menu_sections where id = new.section_id and shop_id = new.shop_id) then
    raise exception 'SECTION_NOT_IN_SHOP';
  end if;
  return new;
end $$;
drop trigger if exists products_section_check on public.products;
create trigger products_section_check before insert or update of section_id on public.products
  for each row execute function public.tg_product_section_check();

-- ---------------------------------------------------------------- privileges
grant select, insert, update, delete on public.menu_sections, public.product_option_groups, public.product_options to anon, authenticated;
grant all on public.menu_sections, public.product_option_groups, public.product_options to service_role;
revoke execute on function public.merchant_respond_order(uuid, boolean, text, int) from public, anon;
grant execute on function public.merchant_respond_order(uuid, boolean, text, int) to authenticated, service_role;
revoke execute on function public.tg_product_section_check() from public, anon, authenticated;

-- ===================== migrations/20261201000008_admin_delete_shop.sql =====================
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

-- ===================== migrations/20261202000009_delivery_enums.sql =====================
-- =====================================================================
-- Migration 9: new enum values for platform delivery (kept in their own
-- migration: a new enum value cannot be used in the transaction that adds it).
-- =====================================================================
alter type public.app_role add value if not exists 'courier';
alter type public.order_status add value if not exists 'AWAITING_PAYMENT' before 'PENDING';

-- new enum values must be committed before they are used
commit;

-- ===================== migrations/20261202000010_platform_delivery.sql =====================
-- =====================================================================
-- Migration 10: platform delivery (Souq El Mantka couriers)
--   * shops choose: self delivery or platform couriers (set by admin)
--   * couriers: availability, assignment by dispatch, pickup (pays the shop
--     in cash), delivery (collects from the customer), refusals
--   * customers who refuse twice must prepay (support confirms the transfer)
--   * courier earnings per order + cash ledger and settlements
-- Idempotent: safe to run more than once.
-- =====================================================================

-- ---------------------------------------------------------------- columns
alter table public.shops add column if not exists delivery_mode text not null default 'self';
do $$ begin
  alter table public.shops add constraint shops_delivery_mode_chk check (delivery_mode in ('self', 'platform'));
exception when duplicate_object then null; end $$;

alter table public.profiles add column if not exists refusal_count int not null default 0;
alter table public.profiles add column if not exists requires_prepayment boolean not null default false;

alter table public.orders add column if not exists placed_at timestamptz;
alter table public.orders add column if not exists delivery_mode text not null default 'self';
alter table public.orders add column if not exists payment_status text not null default 'cash_on_delivery';
alter table public.orders add column if not exists prepay_reference text;
alter table public.orders add column if not exists prepaid_at timestamptz;
alter table public.orders add column if not exists prepaid_confirmed_by uuid references public.profiles(id);
alter table public.orders add column if not exists courier_id uuid references public.profiles(id);
alter table public.orders add column if not exists courier_assigned_at timestamptz;
alter table public.orders add column if not exists picked_up_at timestamptz;
alter table public.orders add column if not exists delivered_at timestamptz;
alter table public.orders add column if not exists courier_fee numeric(10,2);
alter table public.orders add column if not exists courier_paid_shop numeric(10,2);
alter table public.orders add column if not exists courier_collected numeric(10,2);
alter table public.orders add column if not exists refused boolean not null default false;
-- couriers appear in the order history
do $$
declare c text;
begin
  select conname into c from pg_constraint where conrelid = 'public.order_status_history'::regclass and contype = 'c' and pg_get_constraintdef(oid) like '%actor_role%';
  if c is not null then execute format('alter table public.order_status_history drop constraint %I', c); end if;
  alter table public.order_status_history add constraint order_status_history_actor_role_check
    check (actor_role in ('customer','merchant','support','admin','system','courier'));
end $$;
create index if not exists orders_courier_idx on public.orders(courier_id, created_at desc) where courier_id is not null;
create index if not exists orders_dispatch_idx on public.orders(created_at) where delivery_mode = 'platform' and courier_id is null;

create table if not exists public.couriers (
  user_id       uuid primary key references public.profiles(id) on delete cascade,
  phone         text not null,
  vehicle       text not null default 'motorcycle' check (vehicle in ('motorcycle', 'bicycle', 'car', 'walk')),
  is_active     boolean not null default true,
  is_available  boolean not null default false,
  cash_limit    numeric(10,2) not null default 1000,
  notes         text,
  created_by    uuid references public.profiles(id),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
drop trigger if exists couriers_updated on public.couriers;
create trigger couriers_updated before update on public.couriers for each row execute function public.tg_set_updated_at();

create table if not exists public.courier_settlements (
  id          bigint generated always as identity primary key,
  courier_id  uuid not null references public.profiles(id),
  amount      numeric(10,2) not null,     -- cash handed by the courier to the platform (+) or paid to him (-)
  note        text,
  recorded_by uuid references public.profiles(id),
  created_at  timestamptz not null default now()
);
create index if not exists courier_settlements_idx on public.courier_settlements(courier_id, created_at desc);

insert into public.app_settings(key, value, description) values
  ('delivery', '{"platform_fee":15,"courier_pay":10,"refusal_limit":2,"prepay_instapay":"","prepay_wallet":""}',
   'Platform delivery: fee charged to the customer, courier pay per order, refusals before prepayment is required, transfer details')
on conflict (key) do nothing;

-- ---------------------------------------------------------------- helpers
create or replace function public.is_courier(p_user uuid default auth.uid())
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.couriers c join public.user_roles r on r.user_id = c.user_id and r.role = 'courier'
                  where c.user_id = p_user and c.is_active)
$$;

create or replace function public.can_view_order(p_order uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.orders o
     where o.id = p_order
       and (o.customer_id = auth.uid() or public.owns_shop(o.shop_id) or public.is_support() or o.courier_id = auth.uid()))
$$;

-- customers cannot clear their own refusal record
create or replace function public.tg_guard_profile()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if public.is_admin() or auth.uid() is null or public._internal() then return new; end if;
  if new.is_suspended is distinct from old.is_suspended then raise exception 'FORBIDDEN_FIELD:is_suspended' using errcode = '42501'; end if;
  if new.phone is distinct from old.phone and old.phone is not null then raise exception 'FORBIDDEN_FIELD:phone' using errcode = '42501'; end if;
  if new.refusal_count is distinct from old.refusal_count or new.requires_prepayment is distinct from old.requires_prepayment then
    raise exception 'FORBIDDEN_FIELD:prepayment' using errcode = '42501';
  end if;
  return new;
end $$;

-- delivery mode is a platform decision
create or replace function public.tg_guard_shop()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if public.is_admin() or auth.uid() is null or public._internal() then return new; end if;
  if tg_op = 'INSERT' then
    new.status := 'pending'; new.is_featured := false; new.featured_until := null;
    new.rating_avg := 0; new.rating_count := 0; new.commission_rate := null; new.status_reason := null; new.delivery_mode := 'self';
    return new;
  end if;
  if new.status is distinct from old.status or new.is_featured is distinct from old.is_featured
     or new.featured_until is distinct from old.featured_until or new.rating_avg is distinct from old.rating_avg
     or new.rating_count is distinct from old.rating_count or new.commission_rate is distinct from old.commission_rate
     or new.status_reason is distinct from old.status_reason or new.merchant_id is distinct from old.merchant_id
     or new.delivery_mode is distinct from old.delivery_mode then
    raise exception 'FORBIDDEN_FIELD:shop_admin_fields' using errcode = '42501';
  end if;
  return new;
end $$;

-- ---------------------------------------------------------------- state machine (+ courier, + prepayment)
create or replace function public.order_transition_allowed(
  p_from public.order_status, p_to public.order_status, p_role text, p_fulfillment public.fulfillment_type)
returns boolean language sql immutable as $$
  select case p_role
    when 'merchant' then
      (p_from in ('PENDING','ESCALATED') and p_to in ('ACCEPTED','REJECTED'))
      or (p_from = 'ACCEPTED'  and p_to in ('PREPARING','CANCELLED'))
      or (p_from = 'PREPARING' and p_to in ('READY','CANCELLED'))
      or (p_from = 'READY' and p_to = 'OUT_FOR_DELIVERY' and p_fulfillment = 'delivery')
      or (p_from = 'READY' and p_to = 'COMPLETED')
      or (p_from = 'OUT_FOR_DELIVERY' and p_to = 'COMPLETED')
    when 'customer' then p_from in ('AWAITING_PAYMENT','PENDING','ESCALATED') and p_to = 'CANCELLED'
    when 'support'  then (p_from in ('AWAITING_PAYMENT','PENDING','ESCALATED') and p_to = 'CANCELLED') or (p_from = 'AWAITING_PAYMENT' and p_to = 'PENDING')
    when 'admin'    then (p_from not in ('COMPLETED','CANCELLED','REJECTED') and p_to = 'CANCELLED') or (p_from = 'AWAITING_PAYMENT' and p_to = 'PENDING')
    when 'system'   then p_from = 'PENDING' and p_to = 'ESCALATED'
    when 'courier'  then (p_from in ('ACCEPTED','PREPARING','READY') and p_to = 'OUT_FOR_DELIVERY')
                      or (p_from = 'OUT_FOR_DELIVERY' and p_to in ('COMPLETED','CANCELLED'))
    else false
  end
$$;

create or replace function public._status_label_ar(p public.order_status)
returns text language sql immutable as $$
  select case p
    when 'AWAITING_PAYMENT' then 'في انتظار الدفع المسبق'
    when 'PENDING' then 'في انتظار رد المحل'
    when 'ESCALATED' then 'فريق المتابعة بيتواصل مع المحل'
    when 'ACCEPTED' then 'المحل قبل طلبك'
    when 'REJECTED' then 'المحل اعتذر عن الطلب'
    when 'PREPARING' then 'طلبك بيتجهز'
    when 'READY' then 'طلبك جاهز'
    when 'OUT_FOR_DELIVERY' then 'طلبك في الطريق'
    when 'COMPLETED' then 'تم تسليم الطلب'
    when 'CANCELLED' then 'تم إلغاء الطلب'
  end
$$;

create or replace function public.customer_cancel_order(p_order uuid, p_reason text default null)
returns public.orders language plpgsql security definer set search_path = public as $$
declare v_uid uuid := public._require_user(); o public.orders;
begin
  select * into o from public.orders where id = p_order;
  if not found or o.customer_id <> v_uid then raise exception 'ORDER_NOT_FOUND' using errcode = 'P0002'; end if;
  if o.status not in ('AWAITING_PAYMENT','PENDING','ESCALATED') then raise exception 'ORDER_ALREADY_CONFIRMED_CANNOT_CANCEL'; end if;
  return public._change_order_status(p_order, 'CANCELLED', 'customer', coalesce(nullif(trim(p_reason), ''), 'ألغاه العميل'));
end $$;

-- platform-delivery orders are carried by couriers, not marked delivered by the shop
create or replace function public.merchant_update_order_status(p_order uuid, p_status public.order_status, p_note text default null)
returns public.orders language plpgsql security definer set search_path = public as $$
declare v_uid uuid := public._require_user(); o public.orders;
begin
  select * into o from public.orders where id = p_order;
  if not found or not public.owns_shop(o.shop_id, v_uid) then raise exception 'ORDER_NOT_FOUND' using errcode = 'P0002'; end if;
  if p_status in ('ACCEPTED','REJECTED') then return public.merchant_respond_order(p_order, p_status = 'ACCEPTED', p_note, null); end if;
  if o.delivery_mode = 'platform' and o.fulfillment = 'delivery' and p_status in ('OUT_FOR_DELIVERY','COMPLETED') then
    raise exception 'PLATFORM_COURIER_HANDLES_DELIVERY';
  end if;
  if p_status = 'CANCELLED' and coalesce(trim(p_note), '') = '' then raise exception 'CANCEL_REASON_REQUIRED'; end if;
  return public._change_order_status(p_order, p_status, 'merchant', nullif(trim(p_note), ''));
end $$;

create or replace function public.place_order(
  p_shop_id uuid,
  p_items jsonb,                       -- [{"product_id": "...", "quantity": 2, "options": ["<option id>", ...]}, ...]
  p_fulfillment public.fulfillment_type,
  p_client_request_id uuid,
  p_delivery_address text default null,
  p_delivery_lat double precision default null,
  p_delivery_lng double precision default null,
  p_neighborhood_id bigint default null,
  p_notes text default null,
  p_coupon_code text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := public._require_user();
  v_profile public.profiles;
  v_shop public.shops;
  v_existing public.orders;
  v_order_id uuid;
  v_order_number bigint;
  v_subtotal numeric(10,2) := 0;
  v_discount numeric(10,2) := 0;
  v_fee numeric(10,2) := 0;
  v_coupon public.coupons;
  v_rate numeric(5,4) := 0;
  v_platform boolean := false;
  v_prepay boolean := false;
  v_open_count int;
  v_max_open int := public.setting_num('orders', 'max_open_per_customer', 5)::int;
  r record; g record;
  v_cnt int; v_bad int;
begin
  if p_client_request_id is null then raise exception 'CLIENT_REQUEST_ID_REQUIRED'; end if;

  select * into v_existing from public.orders where customer_id = v_uid and client_request_id = p_client_request_id;
  if found then
    return jsonb_build_object('id', v_existing.id, 'order_number', v_existing.order_number, 'duplicate', true);
  end if;

  select * into v_profile from public.profiles where id = v_uid;
  if coalesce(v_profile.phone, '') = '' then raise exception 'PROFILE_PHONE_REQUIRED'; end if;
  if coalesce(trim(v_profile.full_name), '') = '' then raise exception 'PROFILE_NAME_REQUIRED'; end if;

  select count(*) into v_open_count from public.orders where customer_id = v_uid and status in ('AWAITING_PAYMENT','PENDING','ESCALATED');
  v_prepay := coalesce(v_profile.requires_prepayment, false);
  if v_open_count >= v_max_open then raise exception 'TOO_MANY_OPEN_ORDERS'; end if;

  select * into v_shop from public.shops where id = p_shop_id for share;
  if not found or v_shop.status <> 'approved'
     or not exists (select 1 from public.merchants where id = v_shop.merchant_id and status = 'approved') then
    raise exception 'SHOP_UNAVAILABLE';
  end if;
  if public.owns_shop(p_shop_id, v_uid) then raise exception 'CANNOT_ORDER_FROM_OWN_SHOP'; end if;
  if not public.is_open_now(v_shop) then raise exception 'SHOP_CLOSED'; end if;
  if p_fulfillment = 'delivery' and not v_shop.offers_delivery then raise exception 'DELIVERY_NOT_OFFERED'; end if;
  if p_fulfillment = 'pickup' and not v_shop.offers_pickup then raise exception 'PICKUP_NOT_OFFERED'; end if;
  if p_fulfillment = 'delivery' and coalesce(trim(p_delivery_address), '') = '' then raise exception 'DELIVERY_ADDRESS_REQUIRED'; end if;

  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then raise exception 'CART_EMPTY'; end if;
  if jsonb_array_length(p_items) > 50 then raise exception 'CART_TOO_LARGE'; end if;

  -- one line per (product, chosen options) combination
  create temporary table if not exists _cart2 (
    line_key text primary key, product_id uuid, quantity int, option_ids uuid[],
    name text, unit_price numeric(10,2), options jsonb, options_text text) on commit drop;
  truncate _cart2;
  insert into _cart2(line_key, product_id, quantity, option_ids)
  select x.pid::text || ':' || coalesce(array_to_string(x.opts, ','), ''), x.pid, sum(x.qty), x.opts
    from (select (e ->> 'product_id')::uuid as pid, (e ->> 'quantity')::int as qty,
                 (select coalesce(array_agg(distinct o::uuid order by o::uuid), '{}')
                    from jsonb_array_elements_text(coalesce(e -> 'options', '[]'::jsonb)) o) as opts
            from jsonb_array_elements(p_items) e) x
   group by x.pid, x.opts;
  if exists (select 1 from _cart2 where quantity is null or quantity < 1 or quantity > 999) then
    raise exception 'INVALID_QUANTITY';
  end if;

  perform 1 from public.products where id in (select product_id from _cart2) order by id for update;
  perform 1 from public.inventory where product_id in (select product_id from _cart2) order by product_id for update;

  for r in
    select c.line_key, c.product_id, c.option_ids, p.name, p.price, p.is_available, p.is_deleted, p.shop_id
      from _cart2 c left join public.products p on p.id = c.product_id order by c.line_key
  loop
    if r.shop_id is null or r.shop_id <> p_shop_id or r.is_deleted then raise exception 'PRODUCT_NOT_IN_SHOP:%', r.product_id; end if;
    if not r.is_available then raise exception 'PRODUCT_UNAVAILABLE:%', r.name; end if;

    -- every chosen option must belong to this product and be available
    select count(*) into v_bad from unnest(r.option_ids) oid
     where not exists (select 1 from public.product_options o join public.product_option_groups g2 on g2.id = o.group_id
                        where o.id = oid and g2.product_id = r.product_id and o.is_available);
    if v_bad > 0 then raise exception 'OPTION_INVALID:%', r.name; end if;
    -- group rules: required / single / max
    for g in select * from public.product_option_groups where product_id = r.product_id loop
      select count(*) into v_cnt from public.product_options o where o.group_id = g.id and o.id = any(r.option_ids);
      if g.required and v_cnt = 0 then raise exception 'OPTION_REQUIRED:% – %', r.name, g.name; end if;
      if g.type = 'single' and v_cnt > 1 then raise exception 'OPTION_SINGLE:% – %', r.name, g.name; end if;
      if g.max_select is not null and v_cnt > g.max_select then raise exception 'OPTION_MAX:% – %', r.name, g.name; end if;
    end loop;

    update _cart2 c set
      name = r.name,
      unit_price = r.price + coalesce((select sum(o.price_delta) from public.product_options o where o.id = any(r.option_ids)), 0),
      options = coalesce((select jsonb_agg(jsonb_build_object('id', o.id, 'group', g2.name, 'name', o.name, 'price', o.price_delta) order by g2.sort_order, o.sort_order)
                            from public.product_options o join public.product_option_groups g2 on g2.id = o.group_id
                           where o.id = any(r.option_ids)), '[]'::jsonb),
      options_text = (select string_agg(o.name, '، ' order by g2.sort_order, o.sort_order)
                        from public.product_options o join public.product_option_groups g2 on g2.id = o.group_id where o.id = any(r.option_ids))
     where c.line_key = r.line_key;
  end loop;

  -- stock is per product (all option combinations together)
  for r in select c.product_id, sum(c.quantity) qty, max(c.name) name, i.quantity stock
             from _cart2 c join public.inventory i on i.product_id = c.product_id group by c.product_id, i.quantity loop
    if r.stock is not null and r.stock < r.qty then raise exception 'INSUFFICIENT_STOCK:%:%', r.name, r.stock; end if;
  end loop;

  select coalesce(sum(unit_price * quantity), 0) into v_subtotal from _cart2;
  if v_subtotal < v_shop.min_order then raise exception 'BELOW_MIN_ORDER:%', v_shop.min_order; end if;
  v_platform := p_fulfillment = 'delivery' and v_shop.delivery_mode = 'platform';
  if p_fulfillment = 'delivery' then
    v_fee := case when v_platform then public.setting_num('delivery', 'platform_fee', v_shop.delivery_fee) else v_shop.delivery_fee end;
  end if;

  if coalesce(trim(p_coupon_code), '') <> '' then
    select * into v_coupon from public.coupons
     where code = upper(trim(p_coupon_code)) and is_active and (shop_id = p_shop_id or shop_id is null)
       and starts_at <= now() and (ends_at is null or ends_at > now())
     order by shop_id nulls last limit 1 for update;
    if not found then raise exception 'COUPON_INVALID'; end if;
    if v_coupon.usage_limit is not null and v_coupon.used_count >= v_coupon.usage_limit then raise exception 'COUPON_EXHAUSTED'; end if;
    if v_subtotal < v_coupon.min_order then raise exception 'COUPON_MIN_ORDER:%', v_coupon.min_order; end if;
    if (select count(*) from public.orders where customer_id = v_uid and coupon_id = v_coupon.id
          and status not in ('CANCELLED','REJECTED')) >= v_coupon.per_customer_limit then
      raise exception 'COUPON_ALREADY_USED';
    end if;
    v_discount := case v_coupon.discount_type when 'percent' then round(v_subtotal * v_coupon.value / 100, 2) else v_coupon.value end;
    if v_coupon.max_discount is not null then v_discount := least(v_discount, v_coupon.max_discount); end if;
    v_discount := least(v_discount, v_subtotal);
    update public.coupons set used_count = used_count + 1 where id = v_coupon.id;
  end if;

  if coalesce((public.setting('commission') ->> 'enabled')::boolean, false) then
    v_rate := coalesce(v_shop.commission_rate, public.setting_num('commission', 'default_rate', 0));
  end if;

  insert into public.orders(client_request_id, customer_id, shop_id, fulfillment,
      subtotal, discount, delivery_fee, total, coupon_id, commission_rate,
      customer_name, customer_phone, delivery_address, delivery_lat, delivery_lng, neighborhood_id, notes,
      merchant_notified_at, prep_minutes, delivery_mode, payment_status, status, placed_at)
  values (p_client_request_id, v_uid, p_shop_id, p_fulfillment,
      v_subtotal, v_discount, v_fee, v_subtotal - v_discount + v_fee, v_coupon.id, v_rate,
      v_profile.full_name, v_profile.phone,
      case when p_fulfillment = 'delivery' then trim(p_delivery_address) end,
      p_delivery_lat, p_delivery_lng, coalesce(p_neighborhood_id, v_profile.neighborhood_id),
      nullif(trim(p_notes), ''), case when v_prepay then null else now() end, v_shop.prep_minutes,
      case when v_platform then 'platform' else 'self' end,
      case when v_prepay then 'awaiting_prepayment' else 'cash_on_delivery' end,
      case when v_prepay then 'AWAITING_PAYMENT' else 'PENDING' end::public.order_status, now())
  on conflict (customer_id, client_request_id) do nothing
  returning id, order_number into v_order_id, v_order_number;

  if v_order_id is null then
    select * into v_existing from public.orders where customer_id = v_uid and client_request_id = p_client_request_id;
    return jsonb_build_object('id', v_existing.id, 'order_number', v_existing.order_number, 'duplicate', true);
  end if;

  insert into public.order_items(order_id, product_id, product_name, unit_price, quantity, line_total, options, options_text)
  select v_order_id, product_id, name, unit_price, quantity, unit_price * quantity, options, options_text from _cart2 order by line_key;

  update public.inventory i set quantity = i.quantity - c.qty
    from (select product_id, sum(quantity) qty from _cart2 group by product_id) c
   where i.product_id = c.product_id and i.quantity is not null;

  insert into public.order_status_history(order_id, from_status, to_status, actor_id, actor_role, note)
  values (v_order_id, null, case when v_prepay then 'AWAITING_PAYMENT' else 'PENDING' end::public.order_status, v_uid, 'customer',
          case when v_prepay then 'دفع مسبق مطلوب' end);
  perform public._order_activity(v_order_id, 'order_created', 'customer',
    jsonb_build_object('total', v_subtotal - v_discount + v_fee, 'items', (select count(*) from _cart2)));

  if v_prepay then
    -- the shop only hears about it after support confirms the transfer
    perform public._notify(v_uid, 'order_prepay', 'طلبك #' || v_order_number || ' مستني الدفع المسبق',
      'حوّل ' || (v_subtotal - v_discount + v_fee) || ' ج.م واكتب رقم التحويل في صفحة الطلب', v_order_id, 'high',
      jsonb_build_object('title_en', 'Order #' || v_order_number || ' awaiting prepayment'));
    perform public._notify_support(false, 'prepay_waiting', 'طلب #' || v_order_number || ' مستني تأكيد دفع مسبق',
      v_profile.full_name || ' — ' || (v_subtotal - v_discount + v_fee) || ' ج.م', v_order_id, 'high', jsonb_build_object('title_en', 'Prepayment to confirm'));
    perform public._order_activity(v_order_id, 'awaiting_prepayment', 'system', '{}');
  else
    perform public._notify(public.shop_owner(p_shop_id), 'new_order', 'طلب جديد #' || v_order_number,
      'إجمالي ' || (v_subtotal - v_discount + v_fee) || ' ج.م — من فضلك اقبل أو ارفض الطلب',
      v_order_id, 'critical', jsonb_build_object('title_en', 'New order #' || v_order_number));
    perform public._order_activity(v_order_id, 'merchant_notified', 'system', '{}');
    perform public._notify(v_uid, 'order_placed', 'تم إرسال طلبك #' || v_order_number,
      'الطلب وصل للمحل وفي انتظار تأكيده', v_order_id, 'normal',
      jsonb_build_object('title_en', 'Order #' || v_order_number || ' sent'));
  end if;

  return jsonb_build_object('id', v_order_id, 'order_number', v_order_number, 'duplicate', false);
end $$;

-- ---------------------------------------------------------------- prepayment
create or replace function public.customer_prepay_reference(p_order uuid, p_reference text)
returns void language plpgsql security definer set search_path = public as $$
declare v_uid uuid := public._require_user(); o public.orders;
begin
  select * into o from public.orders where id = p_order;
  if not found or o.customer_id <> v_uid then raise exception 'ORDER_NOT_FOUND' using errcode = 'P0002'; end if;
  if o.status <> 'AWAITING_PAYMENT' then raise exception 'ORDER_NOT_AWAITING_PAYMENT'; end if;
  if coalesce(trim(p_reference), '') = '' then raise exception 'REFERENCE_REQUIRED'; end if;
  update public.orders set prepay_reference = left(trim(p_reference), 120) where id = p_order;
  perform public._order_activity(p_order, 'prepay_reference_sent', 'customer', jsonb_build_object('reference', trim(p_reference)));
  perform public._notify_support(false, 'prepay_reference', 'العميل بعت إثبات تحويل للطلب #' || o.order_number,
    'المرجع: ' || trim(p_reference) || ' — المبلغ ' || o.total || ' ج.م', p_order, 'high', jsonb_build_object('title_en', 'Prepayment reference received'));
end $$;

-- support/admin confirm the money arrived → the order goes to the shop and the response timer starts now
create or replace function public.confirm_prepayment(p_order uuid, p_reference text default null)
returns public.orders language plpgsql security definer set search_path = public as $$
declare v_uid uuid := public._require_support(); o public.orders;
begin
  select * into o from public.orders where id = p_order for update;
  if not found then raise exception 'ORDER_NOT_FOUND' using errcode = 'P0002'; end if;
  if o.status <> 'AWAITING_PAYMENT' then raise exception 'ORDER_NOT_AWAITING_PAYMENT'; end if;
  o := public._change_order_status(p_order, 'PENDING', case when public.is_admin(v_uid) then 'admin' else 'support' end, 'تم تأكيد الدفع المسبق');
  -- timers are measured from created_at: restart them now (placed_at keeps the original time)
  update public.orders set payment_status = 'prepaid', prepaid_at = now(), prepaid_confirmed_by = v_uid,
         prepay_reference = coalesce(nullif(trim(p_reference), ''), prepay_reference),
         created_at = now(), merchant_notified_at = now()
   where id = p_order returning * into o;
  perform public._notify(public.shop_owner(o.shop_id), 'new_order', 'طلب جديد #' || o.order_number || ' (مدفوع مقدماً)',
    'إجمالي ' || o.total || ' ج.م — من فضلك اقبل أو ارفض الطلب', p_order, 'critical', jsonb_build_object('title_en', 'New prepaid order #' || o.order_number));
  perform public._order_activity(p_order, 'prepayment_confirmed', 'support', jsonb_build_object('by', v_uid, 'reference', o.prepay_reference));
  return o;
end $$;

-- ---------------------------------------------------------------- couriers
create or replace function public.admin_upsert_courier(p_user uuid, p_phone text, p_vehicle text, p_active boolean, p_cash_limit numeric, p_notes text default null)
returns public.couriers language plpgsql security definer set search_path = public as $$
declare v_admin uuid := public._require_admin(); c public.couriers;
begin
  insert into public.user_roles(user_id, role, granted_by) values (p_user, 'courier', v_admin) on conflict do nothing;
  insert into public.couriers(user_id, phone, vehicle, is_active, cash_limit, notes, created_by)
  values (p_user, regexp_replace(p_phone, '[^0-9+]', '', 'g'), coalesce(p_vehicle, 'motorcycle'), coalesce(p_active, true), coalesce(p_cash_limit, 1000), nullif(trim(p_notes), ''), v_admin)
  on conflict (user_id) do update set phone = excluded.phone, vehicle = excluded.vehicle, is_active = excluded.is_active,
     cash_limit = excluded.cash_limit, notes = excluded.notes, is_available = case when excluded.is_active then public.couriers.is_available else false end
  returning * into c;
  if not p_active then delete from public.user_roles where user_id = p_user and role = 'courier'; end if;
  perform public._audit('upsert_courier', 'courier', p_user::text, to_jsonb(c));
  return c;
end $$;

create or replace function public.courier_set_available(p_available boolean)
returns boolean language plpgsql security definer set search_path = public as $$
declare v_uid uuid := public._require_user();
begin
  if not public.is_courier(v_uid) then raise exception 'FORBIDDEN_COURIER_ONLY' using errcode = '42501'; end if;
  update public.couriers set is_available = p_available where user_id = v_uid;
  return p_available;
end $$;

create or replace function public.assign_courier(p_order uuid, p_courier uuid)
returns public.orders language plpgsql security definer set search_path = public as $$
declare v_uid uuid := public._require_support(); o public.orders; s public.shops; v_name text;
begin
  select * into o from public.orders where id = p_order for update;
  if not found then raise exception 'ORDER_NOT_FOUND' using errcode = 'P0002'; end if;
  if o.delivery_mode <> 'platform' or o.fulfillment <> 'delivery' then raise exception 'NOT_PLATFORM_DELIVERY'; end if;
  if o.status not in ('ACCEPTED','PREPARING','READY') then raise exception 'ORDER_NOT_READY_FOR_COURIER'; end if;
  if not public.is_courier(p_courier) then raise exception 'COURIER_NOT_ACTIVE'; end if;
  select * into s from public.shops where id = o.shop_id;
  select full_name into v_name from public.profiles where id = p_courier;
  update public.orders set courier_id = p_courier, courier_assigned_at = now(),
         courier_fee = public.setting_num('delivery', 'courier_pay', 10)
   where id = p_order returning * into o;
  perform public._notify(p_courier, 'courier_assigned', '🛵 أوردر جديد #' || o.order_number || ' من ' || s.name,
    'استلم من: ' || s.address || ' — ادفع للمحل ' || (o.subtotal - o.discount) || ' ج.م وحصّل من العميل ' || o.total || ' ج.م',
    p_order, 'critical', jsonb_build_object('title_en', 'New delivery #' || o.order_number));
  perform public._notify(public.shop_owner(o.shop_id), 'courier_on_way', 'الطيار ' || coalesce(v_name, '') || ' جاي يستلم الطلب #' || o.order_number,
    '', p_order, 'high', jsonb_build_object('title_en', 'Courier assigned to order #' || o.order_number));
  perform public._notify(o.customer_id, 'courier_assigned_customer', 'الطيار ' || coalesce(v_name, '') || ' هيوصّل طلبك #' || o.order_number,
    '', p_order, 'normal', jsonb_build_object('title_en', 'A courier will deliver order #' || o.order_number));
  perform public._order_activity(p_order, 'courier_assigned', 'support', jsonb_build_object('courier_id', p_courier, 'by', v_uid));
  return o;
end $$;

create or replace function public._require_my_delivery(p_order uuid)
returns public.orders language plpgsql security definer set search_path = public as $$
declare v_uid uuid := public._require_user(); o public.orders;
begin
  select * into o from public.orders where id = p_order for update;
  if not found or o.courier_id is distinct from v_uid or not public.is_courier(v_uid) then raise exception 'ORDER_NOT_FOUND' using errcode = 'P0002'; end if;
  return o;
end $$;

create or replace function public.courier_pickup(p_order uuid, p_paid_to_shop numeric)
returns public.orders language plpgsql security definer set search_path = public as $$
declare o public.orders;
begin
  o := public._require_my_delivery(p_order);
  if p_paid_to_shop is null or p_paid_to_shop < 0 then raise exception 'INVALID_AMOUNT'; end if;
  o := public._change_order_status(p_order, 'OUT_FOR_DELIVERY', 'courier', 'الطيار استلم الطلب ودفع للمحل ' || p_paid_to_shop || ' ج.م');
  update public.orders set picked_up_at = now(), courier_paid_shop = p_paid_to_shop where id = p_order returning * into o;
  perform public._order_activity(p_order, 'courier_picked_up', 'courier', jsonb_build_object('paid_to_shop', p_paid_to_shop));
  return o;
end $$;

create or replace function public.courier_deliver(p_order uuid, p_collected numeric)
returns public.orders language plpgsql security definer set search_path = public as $$
declare o public.orders;
begin
  o := public._require_my_delivery(p_order);
  if p_collected is null or p_collected < 0 then raise exception 'INVALID_AMOUNT'; end if;
  o := public._change_order_status(p_order, 'COMPLETED', 'courier', 'تم التسليم');
  update public.orders set delivered_at = now(),
         courier_collected = case when payment_status = 'prepaid' then 0 else p_collected end
   where id = p_order returning * into o;
  perform public._order_activity(p_order, 'courier_delivered', 'courier', jsonb_build_object('collected', o.courier_collected));
  return o;
end $$;

-- customer refused at the door: the order is cancelled and counted; after N refusals prepayment is required
create or replace function public.courier_report_refused(p_order uuid, p_note text)
returns public.orders language plpgsql security definer set search_path = public as $$
declare o public.orders; v_count int; v_limit int := public.setting_num('delivery', 'refusal_limit', 2)::int;
begin
  o := public._require_my_delivery(p_order);
  if coalesce(trim(p_note), '') = '' then raise exception 'REASON_REQUIRED'; end if;
  o := public._change_order_status(p_order, 'CANCELLED', 'courier', 'العميل رفض الاستلام: ' || trim(p_note));
  update public.orders set refused = true, delivered_at = now(), courier_collected = 0 where id = p_order returning * into o;
  perform set_config('souq.internal', 'on', true);
  update public.profiles set refusal_count = refusal_count + 1,
         requires_prepayment = requires_prepayment or refusal_count + 1 >= v_limit
   where id = o.customer_id returning refusal_count into v_count;
  perform set_config('souq.internal', 'off', true);
  perform public._order_activity(p_order, 'customer_refused', 'courier', jsonb_build_object('note', trim(p_note), 'refusal_count', v_count));
  perform public._notify_admins('customer_refused', 'عميل رفض استلام الطلب #' || o.order_number,
    o.customer_name || ' (' || v_count || ' مرة) — ' || trim(p_note), jsonb_build_object('order_id', o.id, 'title_en', 'Customer refused order #' || o.order_number));
  if v_count >= v_limit then
    perform public._notify(o.customer_id, 'prepay_required', 'الطلبات الجاية لازم تتدفع مقدماً',
      'علشان رفضت استلام طلبات قبل كده، الطلب الجاي هيتبعت للمحل بعد ما تدفعه.', null, 'high', jsonb_build_object('title_en', 'Future orders must be prepaid'));
  end if;
  return o;
end $$;

create or replace function public.admin_reset_prepayment(p_user uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  perform public._require_admin();
  update public.profiles set refusal_count = 0, requires_prepayment = false where id = p_user;
  perform public._audit('reset_prepayment', 'user', p_user::text, '{}');
end $$;

-- ---------------------------------------------------------------- courier money
-- per delivered order the courier: paid the shop X, collected Y from the customer, earns F.
-- cash he owes the platform = collected - paid_to_shop - fee (negative = platform owes him).
create or replace function public.courier_ledger(p_courier uuid default null)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_uid uuid := public._require_user(); v_c uuid := coalesce(p_courier, v_uid); v jsonb; v_tz text := 'Africa/Cairo';
begin
  if v_c <> v_uid and not public.is_support(v_uid) then raise exception 'FORBIDDEN' using errcode = '42501'; end if;
  select jsonb_build_object(
    'today_delivered', count(*) filter (where o.status = 'COMPLETED' and (o.delivered_at at time zone v_tz)::date = (now() at time zone v_tz)::date),
    'today_earnings', coalesce(sum(o.courier_fee) filter (where o.status = 'COMPLETED' and (o.delivered_at at time zone v_tz)::date = (now() at time zone v_tz)::date), 0),
    'total_delivered', count(*) filter (where o.status = 'COMPLETED'),
    'total_refused', count(*) filter (where o.refused),
    'total_earnings', coalesce(sum(o.courier_fee) filter (where o.status = 'COMPLETED'), 0),
    'paid_to_shops', coalesce(sum(o.courier_paid_shop), 0),
    'collected', coalesce(sum(o.courier_collected), 0),
    'owed_to_platform', coalesce(sum(coalesce(o.courier_collected, 0) - coalesce(o.courier_paid_shop, 0)
                         - case when o.status = 'COMPLETED' then coalesce(o.courier_fee, 0) else 0 end)
                         filter (where o.picked_up_at is not null), 0),
    'settled', (select coalesce(sum(amount), 0) from public.courier_settlements where courier_id = v_c),
    'active', count(*) filter (where o.status in ('ACCEPTED','PREPARING','READY','OUT_FOR_DELIVERY')))
  into v from public.orders o where o.courier_id = v_c;
  return v || jsonb_build_object('balance', (v ->> 'owed_to_platform')::numeric - (v ->> 'settled')::numeric);
end $$;

create or replace function public.admin_record_courier_settlement(p_courier uuid, p_amount numeric, p_note text default null)
returns public.courier_settlements language plpgsql security definer set search_path = public as $$
declare v_admin uuid := public._require_admin(); r public.courier_settlements;
begin
  if p_amount is null or p_amount = 0 then raise exception 'INVALID_AMOUNT'; end if;
  insert into public.courier_settlements(courier_id, amount, note, recorded_by) values (p_courier, p_amount, nullif(trim(p_note), ''), v_admin) returning * into r;
  perform public._audit('courier_settlement', 'courier', p_courier::text, to_jsonb(r));
  return r;
end $$;

create or replace function public.admin_couriers_overview()
returns table (user_id uuid, full_name text, phone text, vehicle text, is_active boolean, is_available boolean, cash_limit numeric,
               active_orders int, delivered_today int, ledger jsonb)
language plpgsql stable security definer set search_path = public as $$
begin
  perform public._require_support();
  return query
  select c.user_id, p.full_name, c.phone, c.vehicle, c.is_active, c.is_available, c.cash_limit,
         (select count(*)::int from public.orders o where o.courier_id = c.user_id and o.status in ('ACCEPTED','PREPARING','READY','OUT_FOR_DELIVERY')),
         (select count(*)::int from public.orders o where o.courier_id = c.user_id and o.status = 'COMPLETED'
            and (o.delivered_at at time zone 'Africa/Cairo')::date = (now() at time zone 'Africa/Cairo')::date),
         public.courier_ledger(c.user_id)
    from public.couriers c join public.profiles p on p.id = c.user_id
   order by c.is_active desc, c.is_available desc, p.full_name;
end $$;

-- orders waiting for / out with a courier (dispatch board)
create or replace function public.dispatch_board()
returns table (order_id uuid, order_number bigint, status public.order_status, created_at timestamptz, accepted_at timestamptz,
               estimated_ready_at timestamptz, total numeric, food_cost numeric, shop_name text, shop_address text, shop_phone text,
               shop_lat double precision, shop_lng double precision, customer_name text, delivery_address text,
               courier_id uuid, courier_name text, courier_assigned_at timestamptz, picked_up_at timestamptz, payment_status text)
language plpgsql stable security definer set search_path = public as $$
begin
  perform public._require_support();
  return query
  select o.id, o.order_number, o.status, o.created_at, o.accepted_at, o.estimated_ready_at, o.total, o.subtotal - o.discount,
         s.name, s.address, s.phone, s.lat, s.lng, o.customer_name, o.delivery_address,
         o.courier_id, cp.full_name, o.courier_assigned_at, o.picked_up_at, o.payment_status
    from public.orders o join public.shops s on s.id = o.shop_id left join public.profiles cp on cp.id = o.courier_id
   where o.delivery_mode = 'platform' and o.fulfillment = 'delivery'
     and o.status in ('PENDING','ESCALATED','ACCEPTED','PREPARING','READY','OUT_FOR_DELIVERY')
   order by (o.courier_id is null and o.status in ('ACCEPTED','PREPARING','READY')) desc, o.created_at;
end $$;

create or replace function public.get_order_courier(p_order uuid)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('name', p.full_name, 'phone', c.phone, 'vehicle', c.vehicle)
    from public.orders o join public.couriers c on c.user_id = o.courier_id join public.profiles p on p.id = o.courier_id
   where o.id = p_order and public.can_view_order(p_order)
$$;

create or replace function public.admin_set_delivery_mode(p_shop uuid, p_mode text)
returns void language plpgsql security definer set search_path = public as $$
begin
  perform public._require_admin();
  if p_mode not in ('self', 'platform') then raise exception 'INVALID_MODE'; end if;
  update public.shops set delivery_mode = p_mode, offers_delivery = case when p_mode = 'platform' then true else offers_delivery end where id = p_shop;
  perform public._audit('set_delivery_mode', 'shop', p_shop::text, jsonb_build_object('mode', p_mode));
end $$;

-- ---------------------------------------------------------------- RLS
alter table public.couriers enable row level security;
alter table public.courier_settlements enable row level security;
drop policy if exists couriers_read on public.couriers;
create policy couriers_read on public.couriers for select using (user_id = auth.uid() or public.is_support());
drop policy if exists settlements_read on public.courier_settlements;
create policy settlements_read on public.courier_settlements for select using (courier_id = auth.uid() or public.is_admin());
drop policy if exists orders_read on public.orders;
create policy orders_read on public.orders for select
  using (customer_id = auth.uid() or public.owns_shop(shop_id) or public.is_support() or courier_id = auth.uid());

-- ---------------------------------------------------------------- privileges
grant select, insert, update, delete on public.couriers, public.courier_settlements to anon, authenticated;
grant all on public.couriers, public.courier_settlements to service_role;
grant usage, select on all sequences in schema public to anon, authenticated, service_role;
revoke execute on function public._require_my_delivery(uuid) from public, anon, authenticated;
grant execute on function public.is_courier(uuid), public.can_view_order(uuid) to anon, authenticated;
grant execute on function public.customer_prepay_reference(uuid, text), public.confirm_prepayment(uuid, text),
  public.admin_upsert_courier(uuid, text, text, boolean, numeric, text), public.courier_set_available(boolean),
  public.assign_courier(uuid, uuid), public.courier_pickup(uuid, numeric), public.courier_deliver(uuid, numeric),
  public.courier_report_refused(uuid, text), public.admin_reset_prepayment(uuid), public.courier_ledger(uuid),
  public.admin_record_courier_settlement(uuid, numeric, text), public.admin_couriers_overview(), public.dispatch_board(),
  public.get_order_courier(uuid), public.admin_set_delivery_mode(uuid, text), public.customer_cancel_order(uuid, text),
  public.merchant_update_order_status(uuid, public.order_status, text)
  to authenticated;
grant execute on all functions in schema public to service_role;

-- ===================== migrations/20261202000011_admin_password_reset.sql =====================
-- =====================================================================
-- Migration 11: super admin sets a new password for a user who forgot it
-- (no SMS / real e-mail, so recovery goes through the admin).
-- =====================================================================
create or replace function public.admin_set_user_password(p_user uuid, p_password text)
returns void language plpgsql security definer set search_path = public, extensions as $$
declare v_admin uuid := public._require_admin(); v_n int;
begin
  if p_password is null or length(p_password) < 8 then raise exception 'PASSWORD_TOO_SHORT'; end if;
  update auth.users set encrypted_password = crypt(p_password, gen_salt('bf')) where id = p_user;
  get diagnostics v_n = row_count;
  if v_n = 0 then raise exception 'NOT_FOUND'; end if;
  -- sign the account out everywhere else (someone else may know the old password)
  if p_user <> v_admin and to_regclass('auth.sessions') is not null then
    execute 'delete from auth.sessions where user_id = $1' using p_user;
  end if;
  perform public._audit('reset_password', 'user', p_user::text, '{}');
  perform public._notify(p_user, 'password_reset', 'كلمة السر اتغيرت', 'الإدارة غيّرت كلمة السر بتاعتك بناءً على طلبك. غيّرها من "حسابي" بعد ما تدخل.', null, 'normal', '{}');
end $$;

revoke all on function public.admin_set_user_password(uuid, text) from public, anon;
grant execute on function public.admin_set_user_password(uuid, text) to authenticated;

-- ===================== migrations/20261204000012_scale_performance.sql =====================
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

-- ===================== migrations/20261204000013_delete_account.sql =====================
-- =====================================================================
-- Migration 13: users delete their own account (required by Google Play).
-- Orders stay for the shops' accounting but lose the person's name,
-- phone and address; the login is disabled and the phone can register again.
-- =====================================================================
create or replace function public.delete_my_account()
returns void language plpgsql security definer set search_path = public as $$
declare v_uid uuid := public._require_user();
begin
  if exists (select 1 from public.merchants where user_id = v_uid) then raise exception 'MERCHANT_CONTACT_ADMIN'; end if;
  if public.is_support(v_uid) or exists (select 1 from public.couriers where user_id = v_uid) then raise exception 'STAFF_CONTACT_ADMIN'; end if;
  if exists (select 1 from public.orders where customer_id = v_uid
             and status not in ('COMPLETED', 'CANCELLED', 'REJECTED')) then raise exception 'HAS_OPEN_ORDERS'; end if;

  perform set_config('souq.internal', 'on', true);
  update public.orders set customer_name = 'عميل محذوف', customer_phone = '-', delivery_address = null,
         delivery_lat = null, delivery_lng = null, notes = null where customer_id = v_uid;
  update public.reviews set customer_name = 'عميل' where customer_id = v_uid;
  delete from public.favorites where customer_id = v_uid;
  delete from public.notifications where user_id = v_uid;
  delete from public.post_likes where user_id = v_uid;
  delete from public.post_comments where user_id = v_uid;
  delete from public.push_tokens where user_id = v_uid;
  delete from public.user_roles where user_id = v_uid;
  perform set_config('souq.internal', 'on', true);  -- triggers above may have switched it off
  update public.profiles set full_name = 'حساب محذوف', phone = null, email = null, avatar_url = null, address_text = null,
         lat = null, lng = null, neighborhood_id = null, is_suspended = true where id = v_uid;
  perform set_config('souq.internal', 'off', true);

  -- disable the login and free the phone number
  update auth.users set email = 'deleted+' || v_uid || '@deleted.invalid', phone = null, encrypted_password = null,
         raw_user_meta_data = '{}' where id = v_uid;
  if exists (select 1 from information_schema.columns where table_schema = 'auth' and table_name = 'users' and column_name = 'banned_until') then
    execute 'update auth.users set banned_until = ''infinity'' where id = $1' using v_uid;
  end if;
  if to_regclass('auth.identities') is not null then execute 'delete from auth.identities where user_id = $1' using v_uid; end if;
  if to_regclass('auth.sessions') is not null then execute 'delete from auth.sessions where user_id = $1' using v_uid; end if;
  perform public._audit('delete_account', 'user', v_uid::text, '{}');
end $$;
revoke all on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;

-- ===================== migrations/20261205000014_product_layout.sql =====================
-- =====================================================================
-- Migration 14: how a shop's products are shown to customers
-- ('grid' = picture cards, 'list' = rows). Chosen by the merchant.
-- =====================================================================
alter table public.shops add column if not exists product_layout text not null default 'grid';
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'shops_product_layout_check') then
    alter table public.shops add constraint shops_product_layout_check check (product_layout in ('grid', 'list'));
  end if;
end $$;

-- ===================== migrations/20261205000015_admin_act_as_merchant.sql =====================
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

-- ===================== migrations/20261206000016_distance_delivery_fee.sql =====================
-- Delivery fee by distance.
--   fee = base fee (covers the first base_km) + per_km for every extra started km
-- Shops delivering themselves set base fee / base km / per km in their settings;
-- platform-delivered shops use the platform values in app_settings 'delivery'.
-- per_km = 0 keeps the old flat fee, so nothing changes until a price per km is set.
-- Distance = straight line from the shop to the customer's pin x road factor (1.3),
-- because streets are never a straight line. Computed on the server only.
-- Idempotent.

alter table public.shops add column if not exists delivery_base_km numeric(6,2) not null default 2;
alter table public.shops add column if not exists delivery_per_km numeric(10,2) not null default 0;
do $$ begin
  alter table public.shops add constraint shops_delivery_km_check check (delivery_base_km >= 0 and delivery_per_km >= 0 and delivery_per_km <= 1000);
exception when duplicate_object then null; end $$;
alter table public.orders add column if not exists delivery_km numeric(7,2);

-- platform defaults (existing values win)
update public.app_settings
   set value = jsonb_build_object('base_km', 2, 'per_km', 0, 'courier_per_km', 0, 'road_factor', 1.3) || value
 where key = 'delivery';

-- road distance estimate in km (null when either point is unknown)
create or replace function public.delivery_km(p_shop public.shops, p_lat double precision, p_lng double precision)
returns numeric language sql stable security definer set search_path = public as $$
  select case when p_lat is null or p_lng is null or p_shop.lat is null or p_shop.lng is null then null
    else round((6371 * 2 * asin(sqrt(power(sin(radians(p_shop.lat - p_lat) / 2), 2)
           + cos(radians(p_lat)) * cos(radians(p_shop.lat)) * power(sin(radians(p_shop.lng - p_lng) / 2), 2)))
           * public.setting_num('delivery', 'road_factor', 1.3))::numeric, 1)
  end
$$;

-- pricing used for a shop: base fee, km included, price per extra km
create or replace function public.delivery_pricing(p_shop public.shops)
returns jsonb language sql stable security definer set search_path = public as $$
  select case when p_shop.delivery_mode = 'platform' then jsonb_build_object(
      'base_fee', public.setting_num('delivery', 'platform_fee', p_shop.delivery_fee),
      'base_km', public.setting_num('delivery', 'base_km', 2),
      'per_km', public.setting_num('delivery', 'per_km', 0))
    else jsonb_build_object('base_fee', p_shop.delivery_fee, 'base_km', p_shop.delivery_base_km, 'per_km', p_shop.delivery_per_km) end
$$;

-- fee for a customer point. p_strict: null when the fee depends on distance but
-- the customer location is unknown (place_order then asks for the location).
create or replace function public.delivery_fee_for(p_shop public.shops, p_lat double precision, p_lng double precision, p_strict boolean default false)
returns numeric language plpgsql stable security definer set search_path = public as $$
declare pr jsonb := public.delivery_pricing(p_shop); v_km numeric := public.delivery_km(p_shop, p_lat, p_lng);
  v_base numeric := (pr ->> 'base_fee')::numeric; v_per numeric := (pr ->> 'per_km')::numeric;
begin
  if coalesce(v_per, 0) = 0 then return v_base; end if;
  if v_km is null then return case when p_strict and p_shop.lat is not null then null else v_base end; end if;
  return v_base + v_per * ceil(greatest(0, v_km - (pr ->> 'base_km')::numeric));
end $$;

-- for the cart: what this customer pays for delivery from this shop
create or replace function public.delivery_quote(p_shop uuid, p_lat double precision default null, p_lng double precision default null)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare s public.shops;
begin
  select * into s from public.shops where id = p_shop and (status = 'approved' or id in (select public.my_shop_ids()) or public.is_admin());
  if not found then raise exception 'SHOP_NOT_FOUND' using errcode = 'P0002'; end if;
  return public.delivery_pricing(s) || jsonb_build_object(
    'km', public.delivery_km(s, p_lat, p_lng),
    'fee', public.delivery_fee_for(s, p_lat, p_lng),
    'distance_based', coalesce((public.delivery_pricing(s) ->> 'per_km')::numeric, 0) > 0 and s.lat is not null);
end $$;
grant execute on function public.delivery_quote(uuid, double precision, double precision) to anon, authenticated;

-- remember the distance on each delivery order (shown to merchant / courier, used for courier pay)
create or replace function public.tg_order_delivery_km()
returns trigger language plpgsql security definer set search_path = public as $$
declare s public.shops;
begin
  if new.fulfillment = 'delivery' and new.delivery_km is null and new.delivery_lat is not null then
    select * into s from public.shops where id = new.shop_id;
    new.delivery_km := public.delivery_km(s, new.delivery_lat, new.delivery_lng);
  end if;
  return new;
end $$;
drop trigger if exists orders_delivery_km on public.orders;
create trigger orders_delivery_km before insert on public.orders for each row execute function public.tg_order_delivery_km();

-- place_order charges the distance fee; assign_courier pays the courier per extra km too
do $$
declare d text; f text;
begin
  select pg_get_functiondef(p.oid) into d from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public' and p.proname = 'place_order';
  if position('delivery_fee_for' in d) = 0 then
    f := replace(d,
      'v_fee := case when v_platform then public.setting_num(''delivery'', ''platform_fee'', v_shop.delivery_fee) else v_shop.delivery_fee end;',
      'v_fee := public.delivery_fee_for(v_shop, p_delivery_lat, p_delivery_lng, true);
    if v_fee is null then raise exception ''LOCATION_REQUIRED''; end if;');
    if f = d then raise exception 'distance fee: place_order fee line not found'; end if;
    execute f;
  end if;

  select pg_get_functiondef(p.oid) into d from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public' and p.proname = 'assign_courier';
  if d is not null and position('courier_per_km' in d) = 0 then
    f := replace(d,
      'courier_fee = public.setting_num(''delivery'', ''courier_pay'', 10)',
      'courier_fee = public.setting_num(''delivery'', ''courier_pay'', 10)
           + public.setting_num(''delivery'', ''courier_per_km'', 0) * ceil(greatest(0, coalesce(delivery_km, 0) - public.setting_num(''delivery'', ''base_km'', 2)))');
    if f = d then raise exception 'distance fee: assign_courier pay line not found'; end if;
    execute f;
  end if;
end $$;

-- home / category cards show the fee for the customer's location
create or replace function public.nearby_shops(p_lat double precision default null, p_lng double precision default null, p_city_id bigint default null,
  p_neighborhood_id bigint default null, p_category_id bigint default null, p_search text default null, p_limit integer default 50)
returns table(id uuid, name text, name_en text, description text, logo_url text, cover_url text, category_id bigint, city_id bigint,
  neighborhood_id bigint, address text, phone text, lat double precision, lng double precision, rating_avg numeric, rating_count integer,
  offers_delivery boolean, offers_pickup boolean, delivery_fee numeric, min_order numeric, is_featured boolean, open_now boolean, distance_km double precision)
language sql stable security definer set search_path = public as $function$
  select s.id, s.name, s.name_en, s.description, s.logo_url, s.cover_url,
         s.category_id, s.city_id, s.neighborhood_id, s.address, s.phone,
         s.lat, s.lng, s.rating_avg, s.rating_count,
         s.offers_delivery, s.offers_pickup, public.delivery_fee_for(s, p_lat, p_lng), s.min_order,
         (s.is_featured and (s.featured_until is null or s.featured_until > now())) as is_featured,
         public.is_open_now(s) as open_now,
         case when p_lat is null or p_lng is null or s.lat is null or s.lng is null then null
              else 6371 * 2 * asin(sqrt(power(sin(radians(s.lat - p_lat) / 2), 2)
                   + cos(radians(p_lat)) * cos(radians(s.lat)) * power(sin(radians(s.lng - p_lng) / 2), 2)))
         end as distance_km
  from public.shops s
  join public.merchants m on m.id = s.merchant_id and m.status = 'approved'
  where s.status = 'approved'
    and (p_city_id is null or s.city_id = p_city_id)
    and (p_neighborhood_id is null or s.neighborhood_id = p_neighborhood_id)
    and (p_category_id is null or s.category_id = p_category_id)
    and (p_search is null or p_search = '' or s.name ilike '%' || p_search || '%'
         or s.name_en ilike '%' || p_search || '%' or s.description ilike '%' || p_search || '%')
  order by (s.is_featured and (s.featured_until is null or s.featured_until > now())) desc,
           public.is_open_now(s) desc,
           distance_km asc nulls last,
           s.rating_avg desc
  limit least(greatest(p_limit, 1), 200)
$function$;

-- ===================== migrations/20261206000017_road_distance.sql =====================
-- Real road distance for the delivery fee (replaces the straight line x 1.3 estimate).
-- The database asks OSRM (OpenStreetMap routing, free, no key) for the driving
-- route from the shop pin to the customer pin, through the `http` extension.
-- Results are cached per shop and customer point (~11 m), so a customer who
-- opens the cart and then orders triggers one request only.
-- If the routing service can't be reached, the straight-line distance between
-- the two pins is used (no multiplier) and the quote says so (source = 'straight').
-- Idempotent.

do $$ begin
  create schema if not exists extensions;
  create extension if not exists http with schema extensions;
exception when others then raise notice 'http extension unavailable (%), straight-line fallback only', sqlerrm;
end $$;

create table if not exists public.route_cache (
  shop_id    uuid not null references public.shops(id) on delete cascade,
  lat        numeric(8,4) not null,
  lng        numeric(8,4) not null,
  shop_lat   numeric(8,4) not null,
  shop_lng   numeric(8,4) not null,
  km         numeric(7,2) not null,
  created_at timestamptz not null default now(),
  primary key (shop_id, lat, lng)
);
alter table public.route_cache enable row level security;   -- server functions only

-- driving distance in km between two points from OSRM; null when unavailable
create or replace function public.route_km(p_from_lat double precision, p_from_lng double precision, p_to_lat double precision, p_to_lng double precision)
returns numeric language plpgsql volatile security definer set search_path = public as $$
declare v_schema text; v_status int; v_body text; v_km numeric;
begin
  select n.nspname into v_schema from pg_extension e join pg_namespace n on n.oid = e.extnamespace where e.extname = 'http';
  if v_schema is null then return null; end if;
  begin
    execute format('select %I.http_set_curlopt(%L, %L)', v_schema, 'CURLOPT_TIMEOUT_MS', '4000');
    execute format('select status, content from %I.http_get($1)', v_schema) into v_status, v_body
      using format('https://router.project-osrm.org/route/v1/driving/%s,%s;%s,%s?overview=false&alternatives=false',
                   round(p_from_lng::numeric, 6), round(p_from_lat::numeric, 6), round(p_to_lng::numeric, 6), round(p_to_lat::numeric, 6));
    if v_status = 200 and (v_body::jsonb ->> 'code') = 'Ok' then
      v_km := round((v_body::jsonb -> 'routes' -> 0 ->> 'distance')::numeric / 1000, 1);
    end if;
  exception when others then
    return null;
  end;
  return v_km;
end $$;
revoke all on function public.route_km(double precision, double precision, double precision, double precision) from public, anon, authenticated;

-- straight line between the pins, km (no multiplier)
create or replace function public.straight_km(p_lat1 double precision, p_lng1 double precision, p_lat2 double precision, p_lng2 double precision)
returns numeric language sql immutable as $$
  select round((6371 * 2 * asin(sqrt(power(sin(radians(p_lat2 - p_lat1) / 2), 2)
         + cos(radians(p_lat1)) * cos(radians(p_lat2)) * power(sin(radians(p_lng2 - p_lng1) / 2), 2))))::numeric, 1)
$$;

-- distance for a delivery: {km, source: road | straight}; p_cached_only never calls the routing service
create or replace function public.delivery_route(p_shop public.shops, p_lat double precision, p_lng double precision, p_cached_only boolean default false)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare v_lat numeric := round(p_lat::numeric, 4); v_lng numeric := round(p_lng::numeric, 4); v_km numeric;
begin
  if p_lat is null or p_lng is null or p_shop.lat is null or p_shop.lng is null then return jsonb_build_object('km', null, 'source', null); end if;
  select km into v_km from public.route_cache
   where shop_id = p_shop.id and lat = v_lat and lng = v_lng
     and shop_lat = round(p_shop.lat::numeric, 4) and shop_lng = round(p_shop.lng::numeric, 4)
     and created_at > now() - interval '90 days';
  if v_km is not null then return jsonb_build_object('km', v_km, 'source', 'road'); end if;
  if p_cached_only then return jsonb_build_object('km', null, 'source', null); end if;
  v_km := public.route_km(p_shop.lat, p_shop.lng, p_lat, p_lng);
  if v_km is not null then
    insert into public.route_cache(shop_id, lat, lng, shop_lat, shop_lng, km)
    values (p_shop.id, v_lat, v_lng, round(p_shop.lat::numeric, 4), round(p_shop.lng::numeric, 4), v_km)
    on conflict (shop_id, lat, lng) do update set km = excluded.km, shop_lat = excluded.shop_lat, shop_lng = excluded.shop_lng, created_at = now();
    return jsonb_build_object('km', v_km, 'source', 'road');
  end if;
  return jsonb_build_object('km', public.straight_km(p_shop.lat, p_shop.lng, p_lat, p_lng), 'source', 'straight');
end $$;

create or replace function public.delivery_km(p_shop public.shops, p_lat double precision, p_lng double precision)
returns numeric language sql volatile security definer set search_path = public as $$
  select (public.delivery_route(p_shop, p_lat, p_lng) ->> 'km')::numeric
$$;

create or replace function public.fee_for_km(p_shop public.shops, p_km numeric)
returns numeric language plpgsql stable security definer set search_path = public as $$
declare pr jsonb := public.delivery_pricing(p_shop); v_per numeric := coalesce((pr ->> 'per_km')::numeric, 0);
begin
  if v_per = 0 or p_km is null then return (pr ->> 'base_fee')::numeric; end if;
  return (pr ->> 'base_fee')::numeric + v_per * ceil(greatest(0, p_km - (pr ->> 'base_km')::numeric));
end $$;

create or replace function public.delivery_fee_for(p_shop public.shops, p_lat double precision, p_lng double precision, p_strict boolean default false)
returns numeric language plpgsql volatile security definer set search_path = public as $$
declare v_per numeric := coalesce((public.delivery_pricing(p_shop) ->> 'per_km')::numeric, 0); v_km numeric;
begin
  if v_per = 0 then return public.fee_for_km(p_shop, null); end if;
  v_km := public.delivery_km(p_shop, p_lat, p_lng);
  if v_km is null and p_strict and p_shop.lat is not null then return null; end if;
  return public.fee_for_km(p_shop, v_km);
end $$;

create or replace function public.delivery_quote(p_shop uuid, p_lat double precision default null, p_lng double precision default null)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare s public.shops; r jsonb; pr jsonb;
begin
  select * into s from public.shops where id = p_shop and (status = 'approved' or id in (select public.my_shop_ids()) or public.is_admin());
  if not found then raise exception 'SHOP_NOT_FOUND' using errcode = 'P0002'; end if;
  pr := public.delivery_pricing(s);
  if coalesce((pr ->> 'per_km')::numeric, 0) > 0 then r := public.delivery_route(s, p_lat, p_lng);
  else r := jsonb_build_object('km', null, 'source', null); end if;
  return pr || r || jsonb_build_object(
    'fee', public.fee_for_km(s, (r ->> 'km')::numeric),
    'distance_based', coalesce((pr ->> 'per_km')::numeric, 0) > 0 and s.lat is not null);
end $$;
grant execute on function public.delivery_quote(uuid, double precision, double precision) to anon, authenticated;

-- orders: keep the road distance (cache is warm from the cart quote)
create or replace function public.tg_order_delivery_km()
returns trigger language plpgsql security definer set search_path = public as $$
declare s public.shops;
begin
  if new.fulfillment = 'delivery' and new.delivery_km is null and new.delivery_lat is not null then
    select * into s from public.shops where id = new.shop_id;
    new.delivery_km := public.delivery_km(s, new.delivery_lat, new.delivery_lng);
  end if;
  return new;
end $$;

-- cards: only already-known routes (no routing calls while listing shops);
-- delivery_from = true means "from <base fee>", the exact fee shows in the shop / cart
drop function if exists public.nearby_shops(double precision, double precision, bigint, bigint, bigint, text, integer);
create function public.nearby_shops(p_lat double precision default null, p_lng double precision default null, p_city_id bigint default null,
  p_neighborhood_id bigint default null, p_category_id bigint default null, p_search text default null, p_limit integer default 50)
returns table(id uuid, name text, name_en text, description text, logo_url text, cover_url text, category_id bigint, city_id bigint,
  neighborhood_id bigint, address text, phone text, lat double precision, lng double precision, rating_avg numeric, rating_count integer,
  offers_delivery boolean, offers_pickup boolean, delivery_fee numeric, min_order numeric, is_featured boolean, open_now boolean,
  distance_km double precision, delivery_from boolean)
language sql volatile security definer set search_path = public as $function$
  select s.id, s.name, s.name_en, s.description, s.logo_url, s.cover_url,
         s.category_id, s.city_id, s.neighborhood_id, s.address, s.phone,
         s.lat, s.lng, s.rating_avg, s.rating_count,
         s.offers_delivery, s.offers_pickup, public.fee_for_km(s, r.km), s.min_order,
         (s.is_featured and (s.featured_until is null or s.featured_until > now())),
         public.is_open_now(s),
         d.distance_km,
         coalesce((public.delivery_pricing(s) ->> 'per_km')::numeric, 0) > 0 and s.lat is not null and r.km is null
  from public.shops s
  join public.merchants m on m.id = s.merchant_id and m.status = 'approved'
  cross join lateral (select (public.delivery_route(s, p_lat, p_lng, true) ->> 'km')::numeric as km) r
  cross join lateral (select case when p_lat is null or p_lng is null or s.lat is null or s.lng is null then null
              else 6371 * 2 * asin(sqrt(power(sin(radians(s.lat - p_lat) / 2), 2)
                   + cos(radians(p_lat)) * cos(radians(s.lat)) * power(sin(radians(s.lng - p_lng) / 2), 2)))
         end as distance_km) d
  where s.status = 'approved'
    and (p_city_id is null or s.city_id = p_city_id)
    and (p_neighborhood_id is null or s.neighborhood_id = p_neighborhood_id)
    and (p_category_id is null or s.category_id = p_category_id)
    and (p_search is null or p_search = '' or s.name ilike '%' || p_search || '%'
         or s.name_en ilike '%' || p_search || '%' or s.description ilike '%' || p_search || '%')
  order by (s.is_featured and (s.featured_until is null or s.featured_until > now())) desc,
           public.is_open_now(s) desc,
           d.distance_km asc nulls last,
           s.rating_avg desc
  limit least(greatest(p_limit, 1), 200)
$function$;
grant execute on function public.nearby_shops(double precision, double precision, bigint, bigint, bigint, text, integer) to anon, authenticated;

-- admin: test the routing service now (also run once below); result readable in app_settings 'routing'
create or replace function public.admin_check_routing()
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare k numeric; v jsonb;
begin
  if auth.uid() is not null and not public.is_admin() then raise exception 'FORBIDDEN' using errcode = '42501'; end if;
  -- Kom Ombo centre to a point 3 km north
  k := public.route_km(24.4766, 32.9465, 24.5036, 32.9465);
  v := jsonb_build_object('ok', k is not null, 'sample_km', k, 'straight_km', public.straight_km(24.4766, 32.9465, 24.5036, 32.9465),
         'provider', 'OSRM (router.project-osrm.org)', 'checked_at', now(),
         'http_extension', exists (select 1 from pg_extension where extname = 'http'));
  insert into public.app_settings(key, value, description) values ('routing', v, 'Road distance service status')
  on conflict (key) do update set value = excluded.value, updated_at = now();
  return v;
end $$;
grant execute on function public.admin_check_routing() to authenticated;
select public.admin_check_routing();

-- ===================== migrations/20261207000018_quote_always_distance.sql =====================
-- The cart shows the customer how far they are from the shop while they pick
-- their location, so the quote computes the road distance whenever both pins
-- are known, not only for shops that price by distance. The fee is unchanged
-- (flat shops still pay the base fee). Idempotent.
create or replace function public.delivery_quote(p_shop uuid, p_lat double precision default null, p_lng double precision default null)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare s public.shops; r jsonb; pr jsonb;
begin
  select * into s from public.shops where id = p_shop and (status = 'approved' or id in (select public.my_shop_ids()) or public.is_admin());
  if not found then raise exception 'SHOP_NOT_FOUND' using errcode = 'P0002'; end if;
  pr := public.delivery_pricing(s);
  r := public.delivery_route(s, p_lat, p_lng);
  return pr || r || jsonb_build_object(
    'fee', public.fee_for_km(s, (r ->> 'km')::numeric),
    'distance_based', coalesce((pr ->> 'per_km')::numeric, 0) > 0 and s.lat is not null,
    'shop_located', s.lat is not null);
end $$;
grant execute on function public.delivery_quote(uuid, double precision, double precision) to anon, authenticated;

-- ===================== migrations/20261207000019_customer_confirms_receipt.sql =====================
-- Who moves an order:
--   * the shop: accept, preparing, ready (and "on the way" only when it delivers itself)
--   * the courier: "on the way" (picked up) and "handed over" for platform deliveries
--   * the customer: "received" -> COMPLETED. Nobody else can complete an order.
-- When the courier / shop hands the order over, the customer is asked "did you get it?".
-- Yes -> completed. No -> the order is flagged and support + admins + shop are told.
-- No answer within orders.auto_confirm_minutes (default 120) -> completed automatically,
-- so courier pay, commissions and reports never stay stuck. Admin can complete a disputed order.
-- Idempotent.

alter table public.orders add column if not exists handed_over_at timestamptz;
alter table public.orders add column if not exists handed_over_by text;
alter table public.orders add column if not exists receipt_disputed_at timestamptz;
alter table public.orders add column if not exists receipt_dispute_note text;
alter table public.orders add column if not exists receipt_confirmed_by text;   -- customer | auto | admin

update public.app_settings set value = jsonb_build_object('auto_confirm_minutes', 120) || value where key = 'orders';
insert into public.app_settings(key, value) values ('orders', '{"auto_confirm_minutes": 120}')
  on conflict (key) do nothing;

create or replace function public.order_transition_allowed(p_from order_status, p_to order_status, p_role text, p_fulfillment fulfillment_type)
returns boolean language sql immutable as $$
  select case p_role
    when 'merchant' then
      (p_from in ('PENDING','ESCALATED') and p_to in ('ACCEPTED','REJECTED'))
      or (p_from = 'ACCEPTED'  and p_to in ('PREPARING','CANCELLED'))
      or (p_from = 'PREPARING' and p_to in ('READY','CANCELLED'))
      or (p_from = 'READY' and p_to = 'OUT_FOR_DELIVERY' and p_fulfillment = 'delivery')
    when 'customer' then
      (p_from in ('AWAITING_PAYMENT','PENDING','ESCALATED') and p_to = 'CANCELLED')
      or (p_from = 'OUT_FOR_DELIVERY' and p_to = 'COMPLETED' and p_fulfillment = 'delivery')
      or (p_from = 'READY' and p_to = 'COMPLETED' and p_fulfillment = 'pickup')
    when 'support'  then (p_from in ('AWAITING_PAYMENT','PENDING','ESCALATED') and p_to = 'CANCELLED') or (p_from = 'AWAITING_PAYMENT' and p_to = 'PENDING')
    when 'admin'    then (p_from not in ('COMPLETED','CANCELLED','REJECTED') and p_to = 'CANCELLED') or (p_from = 'AWAITING_PAYMENT' and p_to = 'PENDING')
                      or (p_from in ('READY','OUT_FOR_DELIVERY') and p_to = 'COMPLETED')
    when 'system'   then (p_from = 'PENDING' and p_to = 'ESCALATED') or (p_from in ('READY','OUT_FOR_DELIVERY') and p_to = 'COMPLETED')
    when 'courier'  then (p_from in ('ACCEPTED','PREPARING','READY') and p_to = 'OUT_FOR_DELIVERY')
                      or (p_from = 'OUT_FOR_DELIVERY' and p_to = 'CANCELLED')
    else false
  end
$$;

-- shop / courier: "I handed the order to the customer" -> ask the customer
create or replace function public._hand_over(p_order uuid, p_by text)
returns public.orders language plpgsql security definer set search_path = public as $$
declare o public.orders; s public.shops;
begin
  select * into o from public.orders where id = p_order for update;
  if o.status not in ('READY','OUT_FOR_DELIVERY')
     or (o.fulfillment = 'delivery' and o.status <> 'OUT_FOR_DELIVERY') then
    raise exception 'INVALID_TRANSITION:%->COMPLETED:%', o.status, p_by using errcode = 'P0001';
  end if;
  if o.handed_over_at is not null then return o; end if;
  update public.orders set handed_over_at = now(), handed_over_by = p_by where id = p_order returning * into o;
  select * into s from public.shops where id = o.shop_id;
  perform public._notify(o.customer_id, 'confirm_receipt',
    case when p_by = 'courier' then 'الطيار بيقول إنه سلّمك طلبك #' else s.name || ' بيقول إنه سلّمك طلبك #' end || o.order_number,
    'استلمت الطلب؟ دوس "استلمت" أو "ما استلمتش" في صفحة الطلب.', p_order, 'critical',
    jsonb_build_object('title_en', 'Did you receive order #' || o.order_number || '?'));
  perform public._order_activity(p_order, 'handed_over', p_by, '{}'::jsonb);
  return o;
end $$;

create or replace function public.merchant_update_order_status(p_order uuid, p_status order_status, p_note text default null)
returns public.orders language plpgsql security definer set search_path = public as $$
declare v_uid uuid := public._require_user(); o public.orders;
begin
  select * into o from public.orders where id = p_order;
  if not found or not (public.owns_shop(o.shop_id, v_uid) or public.is_admin(v_uid)) then raise exception 'ORDER_NOT_FOUND' using errcode = 'P0002'; end if;
  if p_status in ('ACCEPTED','REJECTED') then return public.merchant_respond_order(p_order, p_status = 'ACCEPTED', p_note, null); end if;
  if o.delivery_mode = 'platform' and o.fulfillment = 'delivery' and p_status in ('OUT_FOR_DELIVERY','COMPLETED') then
    raise exception 'PLATFORM_COURIER_HANDLES_DELIVERY';
  end if;
  -- the shop can't complete an order: it says it handed it over, the customer confirms
  if p_status = 'COMPLETED' then return public._hand_over(p_order, 'merchant'); end if;
  if p_status = 'CANCELLED' and coalesce(trim(p_note), '') = '' then raise exception 'CANCEL_REASON_REQUIRED'; end if;
  return public._change_order_status(p_order, p_status, 'merchant', nullif(trim(p_note), ''));
end $$;

-- courier: delivered and collected the cash -> the customer confirms
create or replace function public.courier_deliver(p_order uuid, p_collected numeric)
returns public.orders language plpgsql security definer set search_path = public as $$
declare o public.orders;
begin
  o := public._require_my_delivery(p_order);
  if p_collected is null or p_collected < 0 then raise exception 'INVALID_AMOUNT'; end if;
  if o.status <> 'OUT_FOR_DELIVERY' then raise exception 'INVALID_TRANSITION:%->COMPLETED:courier', o.status using errcode = 'P0001'; end if;
  update public.orders set delivered_at = now(),
         courier_collected = case when payment_status = 'prepaid' then 0 else p_collected end
   where id = p_order;
  o := public._hand_over(p_order, 'courier');
  perform public._order_activity(p_order, 'courier_delivered', 'courier', jsonb_build_object('collected', o.courier_collected));
  return o;
end $$;

-- customer: received (completes the order) or not received (flags it)
create or replace function public.customer_confirm_receipt(p_order uuid, p_received boolean, p_note text default null)
returns public.orders language plpgsql security definer set search_path = public as $$
declare v_uid uuid := public._require_user(); o public.orders; s public.shops; v_msg text;
begin
  select * into o from public.orders where id = p_order for update;
  if not found or o.customer_id <> v_uid then raise exception 'ORDER_NOT_FOUND' using errcode = 'P0002'; end if;
  if o.status = 'COMPLETED' then return o; end if;
  if p_received then
    if not public.order_transition_allowed(o.status, 'COMPLETED', 'customer', o.fulfillment) then
      raise exception 'RECEIPT_NOT_YET' using errcode = 'P0001';
    end if;
    o := public._change_order_status(p_order, 'COMPLETED', 'customer', 'العميل أكد إنه استلم الطلب');
    update public.orders set receipt_confirmed_by = 'customer', delivered_at = coalesce(delivered_at, now()),
           handed_over_at = coalesce(handed_over_at, now()), receipt_disputed_at = null
     where id = p_order returning * into o;
    return o;
  end if;
  -- "I didn't get it": only once the shop / courier said they handed it over
  if o.handed_over_at is null then raise exception 'RECEIPT_NOT_YET' using errcode = 'P0001'; end if;
  v_msg := coalesce(nullif(trim(p_note), ''), 'العميل بيقول إنه ما استلمش الطلب');
  update public.orders set receipt_disputed_at = now(), receipt_dispute_note = left(v_msg, 500) where id = p_order returning * into o;
  select * into s from public.shops where id = o.shop_id;
  perform public._notify_support(false, 'receipt_disputed', '⚠️ العميل ما استلمش الطلب #' || o.order_number,
    s.name || ' — ' || v_msg, p_order, 'critical', jsonb_build_object('title_en', 'Customer did not receive order #' || o.order_number));
  perform public._notify_admins('receipt_disputed', '⚠️ العميل ما استلمش الطلب #' || o.order_number, s.name || ' — ' || v_msg,
    jsonb_build_object('order_id', p_order));
  perform public._notify(public.shop_owner(o.shop_id), 'receipt_disputed', 'العميل بيقول إنه ما استلمش الطلب #' || o.order_number,
    v_msg, p_order, 'critical', jsonb_build_object('title_en', 'Customer says order #' || o.order_number || ' was not received'));
  if o.courier_id is not null then
    perform public._notify(o.courier_id, 'receipt_disputed', 'العميل بيقول إنه ما استلمش الطلب #' || o.order_number,
      v_msg, p_order, 'critical', jsonb_build_object('title_en', 'Customer says order #' || o.order_number || ' was not received'));
  end if;
  perform public._order_activity(p_order, 'receipt_disputed', 'customer', jsonb_build_object('note', v_msg));
  return o;
end $$;
grant execute on function public.customer_confirm_receipt(uuid, boolean, text) to authenticated;

-- admin settles a disputed / stuck order as delivered
create or replace function public.admin_complete_order(p_order uuid, p_note text default null)
returns public.orders language plpgsql security definer set search_path = public as $$
declare o public.orders;
begin
  if not public.is_admin() then raise exception 'FORBIDDEN' using errcode = '42501'; end if;
  o := public._change_order_status(p_order, 'COMPLETED', 'admin', coalesce(nullif(trim(p_note), ''), 'الإدارة أكدت التسليم'));
  update public.orders set receipt_confirmed_by = 'admin', delivered_at = coalesce(delivered_at, now()) where id = p_order returning * into o;
  return o;
end $$;
grant execute on function public.admin_complete_order(uuid, text) to authenticated;

-- no answer from the customer -> completed automatically (not when they said "not received")
create or replace function public.process_receipt_autoconfirm()
returns int language plpgsql security definer set search_path = public as $$
declare r record; n int := 0; v_min numeric := public.setting_num('orders', 'auto_confirm_minutes', 120);
begin
  for r in select id from public.orders
            where status in ('READY','OUT_FOR_DELIVERY') and handed_over_at is not null and receipt_disputed_at is null
              and handed_over_at < now() - make_interval(mins => v_min::int)
            for update skip locked loop
    perform public._change_order_status(r.id, 'COMPLETED', 'system', 'تأكيد تلقائي: العميل ما ردش بعد التسليم');
    update public.orders set receipt_confirmed_by = 'auto', delivered_at = coalesce(delivered_at, handed_over_at) where id = r.id;
    n := n + 1;
  end loop;
  return n;
end $$;
revoke all on function public.process_receipt_autoconfirm() from public, anon, authenticated;

do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule('souq-receipt-autoconfirm', '*/5 * * * *', 'select public.process_receipt_autoconfirm()');
  end if;
end $$;

-- ===================== migrations/20261208000020_web_push.sql =====================
-- Phone notifications even when the app is closed (Web Push).
-- A device that turned notifications on is saved in push_tokens (endpoint + keys).
-- Every new row in notifications for that user is relayed, after the transaction
-- commits, through pg_net to the Edge Function "send-push", which signs it with the
-- VAPID key and hands it to the phone's push service (Google / Apple / Mozilla).
-- New orders, reminders and escalations for the shop are "urgent": they stay on
-- screen until tapped and vibrate long.
-- The private config (function URL + shared secret) lives in souq_meta, which the
-- app can't read; the workflow fills it once (keys are generated on GitHub).
-- Without pg_net or config the trigger does nothing, so nothing else can break.
-- Idempotent.

do $$ begin
  create extension if not exists pg_net;
exception when others then raise notice 'pg_net unavailable (%), push disabled', sqlerrm;
end $$;

alter table public.push_tokens add column if not exists p256dh text;
alter table public.push_tokens add column if not exists auth text;
alter table public.push_tokens add column if not exists user_agent text;
alter table public.push_tokens add column if not exists last_seen_at timestamptz not null default now();
alter table public.push_tokens add column if not exists last_push_at timestamptz;
create index if not exists push_tokens_user_idx on public.push_tokens(user_id);

create schema if not exists souq_meta;
revoke all on schema souq_meta from public, anon, authenticated;
create table if not exists souq_meta.push_config (
  id          int primary key default 1 check (id = 1),
  function_url text not null,
  hook_secret  text,
  updated_at   timestamptz not null default now()
);
insert into souq_meta.push_config(id, function_url)
values (1, 'https://icwdjjnhmjcmurbudyml.supabase.co/functions/v1/send-push')
on conflict (id) do nothing;

-- this device: save / refresh its push subscription for the signed-in user
-- (a shared phone that switched accounts moves to the new user)
create or replace function public.register_push(p_endpoint text, p_p256dh text, p_auth text, p_user_agent text default null)
returns void language plpgsql security definer set search_path = public as $$
declare v_uid uuid := public._require_user();
begin
  if coalesce(p_endpoint, '') !~ '^https://' or length(p_endpoint) > 1000
     or coalesce(p_p256dh, '') = '' or coalesce(p_auth, '') = '' then
    raise exception 'INVALID_SUBSCRIPTION';
  end if;
  -- at most 10 devices per user: drop the oldest
  delete from public.push_tokens where id in (
    select id from public.push_tokens where user_id = v_uid and token <> p_endpoint
     order by last_seen_at desc offset 9);
  insert into public.push_tokens(user_id, token, platform, p256dh, auth, user_agent, last_seen_at)
  values (v_uid, p_endpoint, 'web', p_p256dh, p_auth, left(p_user_agent, 300), now())
  on conflict (token) do update set user_id = v_uid, p256dh = excluded.p256dh, auth = excluded.auth,
    user_agent = excluded.user_agent, last_seen_at = now();
end $$;
grant execute on function public.register_push(text, text, text, text) to authenticated;

create or replace function public.unregister_push(p_endpoint text)
returns void language sql security definer set search_path = public as $$
  delete from public.push_tokens where token = p_endpoint and user_id = auth.uid()
$$;
grant execute on function public.unregister_push(text) to authenticated;

-- "try it": sends a notification to my own devices
create or replace function public.send_test_push()
returns int language plpgsql security definer set search_path = public as $$
declare v_uid uuid := public._require_user(); n int;
begin
  select count(*) into n from public.push_tokens where user_id = v_uid and p256dh is not null;
  perform public._notify(v_uid, 'push_test', '🔔 تجربة تنبيه سوق المنطقة',
    'لو شايف الرسالة دي والتطبيق مقفول يبقى التنبيهات شغالة ✓', null, 'critical',
    jsonb_build_object('title_en', 'Souq El Mantka test alert'));
  return n;
end $$;
grant execute on function public.send_test_push() to authenticated;

-- is push ready on the server? (public key is in app_settings 'push', readable by the app)
create or replace function public.push_status()
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'vapid_public', (select value ->> 'vapid_public' from public.app_settings where key = 'push'),
    'pg_net', exists (select 1 from pg_extension where extname = 'pg_net'),
    'configured', exists (select 1 from souq_meta.push_config where hook_secret is not null),
    'my_devices', (select count(*) from public.push_tokens where user_id = auth.uid() and p256dh is not null))
$$;
grant execute on function public.push_status() to authenticated;

-- where tapping the phone notification opens the app
create or replace function public.push_url(n public.notifications)
returns text language sql immutable as $$
  select case
    when n.type in ('new_order', 'order_reminder', 'confirm_in_app', 'order_escalated_merchant', 'post_comment') then '#/merchant/orders'
    when n.type = 'courier_assigned' then '#/courier'
    when n.type in ('order_escalated', 'order_supervisor_alert', 'escalation_assigned', 'escalation_resolved', 'prepay_waiting', 'prepay_reference')
      then '#/control' || coalesce('?order=' || n.order_id, '')
    when n.type in ('order_placed', 'order_status', 'order_eta', 'order_delayed', 'courier_on_way', 'courier_assigned_customer',
                    'confirm_receipt', 'order_prepay', 'prepay_required') and n.order_id is not null
      then '#/orders/' || n.order_id
    else '#/notifications'
  end
$$;

-- relay a new notification to the user's devices (after commit, via pg_net)
create or replace function public.tg_notification_push()
returns trigger language plpgsql security definer set search_path = public as $$
declare c souq_meta.push_config; v_subs jsonb; v_urgent boolean;
begin
  if not exists (select 1 from public.push_tokens where user_id = new.user_id and p256dh is not null) then return null; end if;
  if not exists (select 1 from pg_extension where extname = 'pg_net') then return null; end if;
  select * into c from souq_meta.push_config where id = 1;
  if c.hook_secret is null then return null; end if;
  select jsonb_agg(jsonb_build_object('id', id, 'endpoint', token, 'p256dh', p256dh, 'auth', auth))
    into v_subs from public.push_tokens where user_id = new.user_id and p256dh is not null;
  v_urgent := new.priority = 'critical'
    or new.type in ('new_order', 'order_reminder', 'confirm_in_app', 'order_escalated_merchant', 'courier_assigned', 'receipt_disputed', 'push_test');
  begin
    execute 'select net.http_post(url := $1, body := $2, headers := $3, timeout_milliseconds := 8000)'
      using c.function_url,
            jsonb_build_object('notification_id', new.id, 'subs', v_subs,
              'msg', jsonb_build_object('title', new.title, 'body', new.body, 'url', public.push_url(new),
                     'tag', coalesce('order-' || new.order_id, 'n-' || new.id), 'urgent', v_urgent, 'type', new.type)),
            jsonb_build_object('Content-Type', 'application/json', 'x-souq-secret', c.hook_secret);
    update public.push_tokens set last_push_at = now() where user_id = new.user_id and p256dh is not null;
  exception when others then
    raise warning 'push relay failed: %', sqlerrm;   -- never block the notification itself
  end;
  return null;
end $$;
revoke all on function public.tg_notification_push() from public, anon, authenticated;

drop trigger if exists notifications_push on public.notifications;
create trigger notifications_push after insert on public.notifications
  for each row execute function public.tg_notification_push();

-- the function answers {"gone":[ids]} for phones that uninstalled / turned notifications off;
-- clean those subscriptions up from pg_net's response log
create or replace function public.process_push_cleanup()
returns int language plpgsql security definer set search_path = public as $$
declare n int := 0;
begin
  if not exists (select 1 from pg_extension where extname = 'pg_net') then return 0; end if;
  execute $q$
    with gone as (
      select distinct (g.v)::bigint as id
        from net._http_response r
        cross join lateral jsonb_array_elements_text(r.content::jsonb -> 'gone') g(v)
       where r.created > now() - interval '30 minutes' and r.status_code = 200
         and r.content like '{"souq_push":%' and jsonb_typeof(r.content::jsonb -> 'gone') = 'array')
    delete from public.push_tokens t using gone where t.id = gone.id
  $q$;
  get diagnostics n = row_count;
  return n;
exception when others then
  raise warning 'push cleanup failed: %', sqlerrm;
  return 0;
end $$;
revoke all on function public.process_push_cleanup() from public, anon, authenticated;

do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule('souq-push-cleanup', '*/10 * * * *', 'select public.process_push_cleanup()');
  end if;
end $$;

-- ===================== migrations/20261208000021_push_keys_in_db.sql =====================
-- Web Push keys live in the private souq_meta schema (the GitHub token can't manage
-- Edge Function secrets). The database sends the VAPID key pair with each relay call,
-- so the send-push function holds no secrets of its own. Idempotent.
alter table souq_meta.push_config add column if not exists vapid_public text;
alter table souq_meta.push_config add column if not exists vapid_private text;

create or replace function public.push_status()
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'vapid_public', (select value ->> 'vapid_public' from public.app_settings where key = 'push'),
    'pg_net', exists (select 1 from pg_extension where extname = 'pg_net'),
    'configured', exists (select 1 from souq_meta.push_config where vapid_private is not null),
    'my_devices', (select count(*) from public.push_tokens where user_id = auth.uid() and p256dh is not null))
$$;

create or replace function public.tg_notification_push()
returns trigger language plpgsql security definer set search_path = public as $$
declare c souq_meta.push_config; v_subs jsonb; v_urgent boolean;
begin
  if not exists (select 1 from public.push_tokens where user_id = new.user_id and p256dh is not null) then return null; end if;
  if not exists (select 1 from pg_extension where extname = 'pg_net') then return null; end if;
  select * into c from souq_meta.push_config where id = 1;
  if c.vapid_private is null or c.vapid_public is null then return null; end if;
  select jsonb_agg(jsonb_build_object('id', id, 'endpoint', token, 'p256dh', p256dh, 'auth', auth))
    into v_subs from public.push_tokens where user_id = new.user_id and p256dh is not null;
  v_urgent := new.priority = 'critical'
    or new.type in ('new_order', 'order_reminder', 'confirm_in_app', 'order_escalated_merchant', 'courier_assigned', 'receipt_disputed', 'push_test');
  begin
    execute 'select net.http_post(url := $1, body := $2, headers := $3, timeout_milliseconds := 8000)'
      using c.function_url,
            jsonb_build_object('notification_id', new.id, 'subs', v_subs,
              'vapid', jsonb_build_object('public', c.vapid_public, 'private', c.vapid_private),
              'msg', jsonb_build_object('title', new.title, 'body', new.body, 'url', public.push_url(new),
                     'tag', coalesce('order-' || new.order_id, 'n-' || new.id), 'urgent', v_urgent, 'type', new.type)),
            jsonb_build_object('Content-Type', 'application/json');
    update public.push_tokens set last_push_at = now() where user_id = new.user_id and p256dh is not null;
  exception when others then
    raise warning 'push relay failed: %', sqlerrm;   -- never block the notification itself
  end;
  return null;
end $$;
revoke all on function public.tg_notification_push() from public, anon, authenticated;

-- ===================== migrations/20261209000022_app_alarm_devices.sql =====================
-- Android app: loud alarm for new orders while the app is closed.
-- The app's background service can't use the web session (refreshing it there would
-- sign the user out of the app's web view), so each phone gets its own random key:
--   register_alarm_device()  (signed in)  -> key, stored here only as a sha256 hash
--   alarm_poll(key, after)   (no sign-in) -> the user's new notifications since `after`
-- The key reads nothing but the owner's own recent notifications. Idempotent.

create table if not exists public.alarm_devices (
  id           bigint generated always as identity primary key,
  user_id      uuid not null references public.profiles(id) on delete cascade,
  key_hash     text not null unique,
  label        text,
  created_at   timestamptz not null default now(),
  last_poll_at timestamptz
);
create index if not exists alarm_devices_user_idx on public.alarm_devices(user_id);
alter table public.alarm_devices enable row level security;   -- server functions only

create or replace function public.register_alarm_device(p_label text default null)
returns text language plpgsql security definer set search_path = public as $$
declare v_uid uuid := public._require_user(); v_key text;
begin
  v_key := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
  -- at most 5 phones per user: drop the oldest
  delete from public.alarm_devices where id in (
    select id from public.alarm_devices where user_id = v_uid order by coalesce(last_poll_at, created_at) desc offset 4);
  insert into public.alarm_devices(user_id, key_hash, label)
  values (v_uid, encode(sha256(convert_to(v_key, 'UTF8')), 'hex'), left(p_label, 100));
  return v_key;
end $$;
grant execute on function public.register_alarm_device(text) to authenticated;

create or replace function public.unregister_alarm_device(p_key text)
returns void language sql security definer set search_path = public as $$
  delete from public.alarm_devices where key_hash = encode(sha256(convert_to(coalesce(p_key, ''), 'UTF8')), 'hex')
$$;
grant execute on function public.unregister_alarm_device(text) to anon, authenticated;

-- {ok, last_id, items:[{id,type,title,body,order_id,urgent,url}]}; first call (after = null) returns no items
create or replace function public.alarm_poll(p_key text, p_after bigint default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare d public.alarm_devices; v_last bigint; v_items jsonb;
begin
  select * into d from public.alarm_devices where key_hash = encode(sha256(convert_to(coalesce(p_key, ''), 'UTF8')), 'hex');
  if not found then return jsonb_build_object('ok', false); end if;
  update public.alarm_devices set last_poll_at = now() where id = d.id;
  select coalesce(max(id), 0) into v_last from public.notifications where user_id = d.user_id;
  if p_after is null then return jsonb_build_object('ok', true, 'last_id', v_last, 'items', '[]'::jsonb); end if;
  select coalesce(jsonb_agg(x order by (x ->> 'id')::bigint), '[]'::jsonb) into v_items from (
    select jsonb_build_object('id', n.id, 'type', n.type, 'title', n.title, 'body', n.body, 'order_id', n.order_id,
             'url', public.push_url(n),
             'urgent', n.priority = 'critical' or n.type in ('new_order', 'order_reminder', 'confirm_in_app',
                       'order_escalated_merchant', 'courier_assigned', 'receipt_disputed', 'push_test')) as x
      from public.notifications n
     where n.user_id = d.user_id and n.id > p_after and n.created_at > now() - interval '15 minutes'
     order by n.id limit 10) t;
  return jsonb_build_object('ok', true, 'last_id', v_last, 'items', v_items);
end $$;
grant execute on function public.alarm_poll(text, bigint) to anon, authenticated;

-- deleting the account (profile renamed to "حساب محذوف") removes its phones too
create or replace function public.tg_alarm_devices_cleanup()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.full_name = 'حساب محذوف' and new.phone is null and old.full_name is distinct from new.full_name then
    delete from public.alarm_devices where user_id = new.id;
  end if;
  return null;
end $$;
drop trigger if exists profiles_alarm_devices_cleanup on public.profiles;
create trigger profiles_alarm_devices_cleanup after update of full_name on public.profiles
  for each row execute function public.tg_alarm_devices_cleanup();

-- ===================== seed.sql =====================
-- =====================================================================
-- SOUQ EL MANTKA – initial reference data
-- Safe to re-run (upserts). Prices / rates are starter values that the
-- super admin can change from the dashboard.
-- =====================================================================

-- ---------------------------------------------------------------- categories
insert into public.categories (slug, name_ar, name_en, icon, color, sort_order) values
  ('supermarkets',  'سوبر ماركت وبقالة',        'Supermarkets & Groceries',       'shopping-basket', '#2E8B57', 1),
  ('pharmacies',    'صيدليات',                  'Pharmacies',                     'pill',            '#0EA5E9', 2),
  ('restaurants',   'مطاعم وكافيهات',           'Restaurants & Cafes',            'utensils',        '#F59E0B', 3),
  ('mobiles',       'موبايلات وإكسسوارات',      'Mobile Phones & Accessories',    'smartphone',      '#6366F1', 4),
  ('fashion',       'ملابس وموضة',              'Clothing & Fashion',             'shirt',           '#EC4899', 5),
  ('electronics',   'إلكترونيات',               'Electronics',                    'tv',              '#8B5CF6', 6),
  ('produce',       'خضار وفاكهة',              'Vegetables & Fruits',            'apple',           '#22C55E', 7),
  ('home',          'أدوات منزلية',             'Home Supplies',                  'home',            '#14B8A6', 8),
  ('automotive',    'موتوسيكلات وسيارات',       'Motorcycle & Automotive',        'bike',            '#EF4444', 9),
  ('maintenance',   'صيانة وتصليحات',           'Maintenance & Repairs',          'wrench',          '#64748B', 10),
  ('beauty',        'تجميل وعناية شخصية',       'Beauty & Personal Care',         'sparkles',        '#D946EF', 11),
  ('sports',        'ملاعب ونوادي رياضية',      'Sports Facilities',              'dumbbell',        '#F97316', 12),
  ('other',         'خدمات محلية أخرى',         'Other Local Services',           'store',           '#123C32', 13)
on conflict (slug) do update set name_ar = excluded.name_ar, name_en = excluded.name_en,
  icon = excluded.icon, color = excluded.color, sort_order = excluded.sort_order;

-- ---------------------------------------------------------------- launch market: Kom Ombo, Aswan
insert into public.cities (name_ar, name_en, governorate_ar, governorate_en, lat, lng) values
  ('كوم أمبو', 'Kom Ombo', 'أسوان', 'Aswan', 24.4766, 32.9465)
on conflict (name_en, governorate_en) do nothing;

-- Starter neighbourhoods. REVIEW AND EDIT these from Admin → Locations before
-- launch so they match the areas you actually serve.
insert into public.neighborhoods (city_id, name_ar, name_en, lat, lng)
select c.id, n.name_ar, n.name_en, n.lat, n.lng
from public.cities c,
  (values ('وسط البلد', 'Downtown', 24.4766, 32.9465),
          ('منطقة المحطة', 'Railway Station Area', 24.4790, 32.9440)) as n(name_ar, name_en, lat, lng)
where c.name_en = 'Kom Ombo'
on conflict (city_id, name_en) do nothing;

-- ---------------------------------------------------------------- settings
insert into public.app_settings (key, value, description) values
  ('order_timers', '{"reminder_seconds":30,"escalation_seconds":60,"supervisor_seconds":180,"lock_minutes":10}',
     'Merchant reminder, escalation to customer service, supervisor alert, follow-up lock duration'),
  ('commission', '{"enabled":true,"default_rate":0.05}',
     'Commission per COMPLETED order (rate 0..1). Recorded as due; collected manually until a payment gateway is configured'),
  ('orders', '{"max_open_per_customer":5}', 'Anti-abuse limit for simultaneous unconfirmed orders'),
  ('notifications', '{"merchant_sound":true,"browser_notifications":true,"sms_enabled":false,"push_enabled":false}',
     'sms / push require external providers (see docs/INTEGRATIONS.md)'),
  ('monetization', '{"featured_price_monthly":300,"sponsored_product_price_weekly":50,"banner_ad_price_weekly":150}',
     'Price list shown to merchants (EGP). Nothing is charged automatically'),
  ('payments', '{"online_gateway_configured":false,"manual_methods":["cash","bank_transfer","instapay","vodafone_cash"]}',
     'Online payments are disabled until a gateway (Paymob / Fawry …) is integrated'),
  ('platform', '{"support_phone":"","support_whatsapp":"","default_city":"Kom Ombo"}', 'Public contact info')
on conflict (key) do nothing;

-- ---------------------------------------------------------------- subscription plans (EGP / month)
insert into public.subscription_plans (code, name_ar, name_en, price_monthly, max_products, featured_included, features_ar, features_en, sort_order) values
  ('free',  'مجاني',   'Free',  0,   20,   false, array['حتى 20 منتج','استقبال طلبات بلا حدود'], array['Up to 20 products','Unlimited orders'], 1),
  ('basic', 'أساسي',   'Basic', 150, 200,  false, array['حتى 200 منتج','تقارير المبيعات','كوبونات خصم'], array['Up to 200 products','Sales reports','Discount coupons'], 2),
  ('pro',   'احترافي', 'Pro',   350, null, true,  array['منتجات بلا حدود','ظهور مميز في الرئيسية','أولوية في البحث'], array['Unlimited products','Featured on home page','Search priority'], 3)
on conflict (code) do nothing;
