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
