-- "Big app" scenario: 50k customers, 500 shops, 25k products, 30 couriers,
-- 2,000 orders/day for 365 days (730k orders), feed activity.
set session_replication_role = replica;  -- bulk load: skip triggers/FK checks
\timing on
create temp table cust as select gen_random_uuid() id, g from generate_series(1, 50000) g;
create temp table merch as select gen_random_uuid() uid, gen_random_uuid() mid, gen_random_uuid() sid, g from generate_series(1, 500) g;
create temp table cour as select gen_random_uuid() id, g from generate_series(1, 30) g;

insert into auth.users(id, email, phone, raw_user_meta_data)
select id, '2010' || lpad(g::text, 8, '0') || '@phone.x', '2010' || lpad(g::text, 8, '0'), '{}'::jsonb from cust
union all select uid, '2011' || lpad(g::text, 8, '0') || '@phone.x', '2011' || lpad(g::text, 8, '0'), '{}' from merch
union all select id, '2012' || lpad(g::text, 8, '0') || '@phone.x', '2012' || lpad(g::text, 8, '0'), '{}' from cour;

insert into profiles(id, full_name, phone, city_id, address_text, lat, lng)
select id, 'عميل رقم ' || g, '2010' || lpad(g::text, 8, '0'), (select min(id) from cities), 'شارع ' || g % 300 || '، كوم أمبو', 24.45 + random() * .05, 32.92 + random() * .05 from cust
union all select uid, 'تاجر ' || g, '2011' || lpad(g::text, 8, '0'), (select min(id) from cities), 'السوق', 24.47, 32.94 from merch
union all select id, 'طيار ' || g, '2012' || lpad(g::text, 8, '0'), (select min(id) from cities), 'x', 24.47, 32.94 from cour;
insert into user_roles(user_id, role) select id, 'customer'::app_role from cust union all select uid, 'merchant' from merch union all select id, 'courier' from cour;
insert into couriers(user_id, phone, vehicle, is_active, is_available, cash_limit) select id, '2012' || lpad(g::text, 8, '0'), 'motorcycle', true, g % 2 = 0, 1000 from cour;

insert into merchants(id, user_id, owner_name, phone, status) select mid, uid, 'تاجر ' || g, '2011' || lpad(g::text, 8, '0'), 'approved' from merch;
insert into shops(id, merchant_id, category_id, name, description, phone, whatsapp, city_id, address, lat, lng, status, offers_delivery, delivery_fee, delivery_mode, working_hours, logo_url, cover_url)
select sid, mid, (select (array_agg(id order by id))[1 + g % count(*)] from categories), 'محل رقم ' || g,
  'وصف المحل والخدمات اللي بيقدمها لأهل المنطقة، أكل طازة وأسعار حلوة', '2011' || lpad(g::text, 8, '0'), '2011' || lpad(g::text, 8, '0'),
  (select min(id) from cities), 'شارع السوق رقم ' || g, 24.47 + random() * .03, 32.94 + random() * .03, 'approved', true, 10,
  case when g % 3 = 0 then 'platform' else 'self' end,
  '{"0":{"open":"09:00","close":"23:00"},"1":{"open":"09:00","close":"23:00"},"2":{"open":"09:00","close":"23:00"},"3":{"open":"09:00","close":"23:00"},"4":{"open":"09:00","close":"23:00"},"5":{"open":"09:00","close":"23:00"},"6":{"open":"09:00","close":"23:00"}}',
  'https://x.supabase.co/storage/v1/object/public/media/shops/' || sid || '/logo.webp', 'https://x.supabase.co/storage/v1/object/public/media/shops/' || sid || '/cover.webp'
from merch;
create temp table prod as select gen_random_uuid() id, m.sid, p, (20 + random() * 180)::numeric(10,2) price from merch m, generate_series(1, 50) p;
insert into products(id, shop_id, name, description, price) select id, sid, 'منتج ' || p, 'وصف قصير للمنتج', price from prod;
create index on prod(sid, p);

-- orders: 2,000 per day for a year
create temp table ord as
select gen_random_uuid() id, g, null::uuid cust_dummy,
       now() - (g / 2000.0) * interval '1 day' ts, 1 + (g * 31 % 500) shop_g, 1 + (g::bigint * 7919 % 50000)::int cust_g
from generate_series(1, 730000) g;
create temp table custn as select id, g from cust; create index on custn(g);
create temp table merchn as select sid, uid, g from merch; create index on merchn(g);
insert into orders(id, client_request_id, customer_id, shop_id, status, fulfillment, subtotal, discount, delivery_fee, total, commission_rate,
  customer_name, customer_phone, delivery_address, delivery_lat, delivery_lng, notes, created_at, placed_at, merchant_notified_at, responded_at, accepted_at, completed_at,
  prep_minutes, estimated_ready_at, delivery_mode, payment_status, courier_id, courier_assigned_at, picked_up_at, delivered_at, courier_fee, courier_paid_shop, courier_collected)
select o.id, gen_random_uuid(), c.id, m.sid,
  case when o.g % 20 = 0 then 'CANCELLED'::order_status when o.g % 33 = 0 then 'REJECTED' else 'COMPLETED' end,
  'delivery', 150, 0, 10, 160, 0.05, 'عميل رقم ' || o.cust_g, '2010' || lpad(o.cust_g::text, 8, '0'), 'شارع ' || o.cust_g % 300 || '، كوم أمبو', 24.46, 32.93,
  case when o.g % 5 = 0 then 'من غير بصل لو سمحت' end,
  o.ts, o.ts, o.ts, o.ts + interval '40 sec', o.ts + interval '40 sec', o.ts + interval '45 min', 20, o.ts + interval '20 min',
  case when o.shop_g % 3 = 0 then 'platform' else 'self' end, 'cash_on_delivery',
  case when o.shop_g % 3 = 0 then (select id from cour where g = 1 + o.g % 30) end,
  case when o.shop_g % 3 = 0 then o.ts + interval '2 min' end, case when o.shop_g % 3 = 0 then o.ts + interval '22 min' end, case when o.shop_g % 3 = 0 then o.ts + interval '45 min' end,
  case when o.shop_g % 3 = 0 then 10 end, case when o.shop_g % 3 = 0 then 150 end, case when o.shop_g % 3 = 0 then 160 end
from ord o join custn c on c.g = o.cust_g join merchn m on m.g = o.shop_g;
-- a few live orders right now
update orders set status = 'PENDING', completed_at = null where id in (select id from ord where g <= 15);
update orders set status = 'PREPARING', completed_at = null where id in (select id from ord where g between 16 and 60);

insert into order_items(order_id, product_id, product_name, unit_price, quantity, line_total, options_text)
select o.id, p.id, 'منتج ' || p.p, p.price, 1 + k % 2, p.price * (1 + k % 2), case when k = 1 and o.g % 3 = 0 then 'حجم كبير، إضافة جبنة' end
from ord o join merchn m on m.g = o.shop_g cross join generate_series(1, 2 + (o.g % 2)) k join prod p on p.sid = m.sid and p.p = 1 + (o.g + k) % 50;

insert into order_status_history(order_id, from_status, to_status, actor_id, actor_role, created_at)
select o.id, s.f::order_status, s.t::order_status, null, s.r, o.ts + s.d
from ord o cross join (values (null, 'PENDING', 'customer', interval '0'), ('PENDING', 'ACCEPTED', 'merchant', interval '40 sec'), ('ACCEPTED', 'PREPARING', 'merchant', interval '1 min'),
  ('PREPARING', 'READY', 'merchant', interval '20 min'), ('READY', 'OUT_FOR_DELIVERY', 'merchant', interval '22 min'), ('OUT_FOR_DELIVERY', 'COMPLETED', 'merchant', interval '45 min')) s(f, t, r, d);

insert into order_activity(order_id, event, actor_role, details, created_at)
select o.id, e, 'system', '{"by":"system"}', o.ts from ord o cross join unnest(array['placed', 'merchant_notified', 'accepted', 'completed']) e;

-- notifications: customer gets ~5 per order, merchant ~2
insert into notifications(user_id, type, title, body, order_id, priority, is_read, created_at)
select c.id, 'order_status', 'طلبك #' || o.g || ' اتحدث', 'حالة طلبك دلوقتي: ' || s, o.id, 'normal', true, o.ts
from ord o join custn c on c.g = o.cust_g cross join unnest(array['تم القبول', 'جاري التجهيز', 'جاهز', 'في الطريق', 'مكتمل']) s;
insert into notifications(user_id, type, title, body, order_id, priority, is_read, created_at)
select m.uid, t, 'طلب جديد #' || o.g, 'إجمالي 160 ج.م — من فضلك اقبل أو ارفض الطلب', o.id, 'critical', true, o.ts
from ord o join merchn m on m.g = o.shop_g cross join unnest(array['new_order', 'order_reminder']) t;

-- social feed: 40 posts per shop, 300k likes
insert into posts(shop_id, author_id, body, images, created_at)
select m.sid, m.uid, 'عرض النهارده: خصم 20% على كل الوجبات لحد الساعة 10 بالليل! تعالوا جربوا', array['https://x.supabase.co/storage/v1/object/public/media/posts/' || gen_random_uuid() || '.webp'], now() - random() * interval '365 days'
from merchn m, generate_series(1, 40);
insert into post_likes(post_id, user_id) select p.id, c.id from (select id, row_number() over () rn from posts) p cross join generate_series(1, 15) k join custn c on c.g = 1 + (p.rn * 13 + k * 977) % 50000 on conflict do nothing;

insert into reviews(order_id, shop_id, customer_id, rating, comment)
select o.id, m.sid, c.id, 3 + o.g % 3, 'أكل حلو وتوصيل سريع' from ord o join custn c on c.g = o.cust_g join merchn m on m.g = o.shop_g where o.g % 4 = 0 and o.g > 60
on conflict do nothing;
set session_replication_role = origin;
vacuum analyze;
