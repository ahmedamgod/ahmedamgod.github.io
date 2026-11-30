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
