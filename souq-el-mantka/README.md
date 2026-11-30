# سوق المنطقة – SOUQ EL MANTKA

> **كل اللي محتاجه... حواليك.** — Everything You Need, Around You.

A local marketplace connecting customers in **Kom Ombo, Aswan** with neighborhood shops,
merchants and service providers. Built to expand city by city across Egypt.

Arabic-first (RTL) with full English support. Mobile-first PWA.

---

## What's inside

| Area | Highlights |
|---|---|
| **Customer app** (`/`) | Phone login (password or SMS OTP), city/neighborhood + GPS location, nearby shops sorted by distance, search (products/shops/services), 13 categories, shop pages (hours, map, call/WhatsApp, reviews), single-shop cart, delivery or pickup, coupons, live order tracking, cancel unconfirmed orders, reorder, favorites, reviews, notifications, complaints |
| **Merchant dashboard** (`/merchant`) | Registration → admin approval, open/closed switch, working hours, logo/cover/gallery, map location, products + images + stock, availability, sale prices, coupons, **live incoming orders with repeating audible alarm**, server-time response countdown, accept/reject/status flow, sales reports, response-performance score, reviews + replies, subscription requests |
| **Order Control Center** (`/control`) | مركز متابعة الطلبات: real-time queue of pending/escalated orders, waiting timers, one-tap **CALL MERCHANT** (`tel:`), call-result recording (6 merchant + 4 customer outcomes), follow-up notes, in-app message to customer, merchant re-alert, assignment **locking** (one employee per order), supervisor take-over/assign, full activity timeline, employee performance |
| **Admin dashboard** (`/admin`) | KPIs (customers, merchants, shops, approvals, orders by state, delayed, sales, subscription/commission/ads revenue, complaints, response time), shop approval/suspension, users & roles, employees & permissions, categories, cities/neighborhoods, product moderation & sponsorship, orders & admin cancel, subscriptions/plans/commissions/payments (manual collection), ads & campaigns, platform coupons, configurable timers/commission/notifications, merchant & employee performance reports, complaints, audit log |

### Smart order follow-up (server-side)

```
0s   order created (PENDING) → merchant notified instantly (realtime + alarm)
30s  reminder to merchant                         ┐
60s  ESCALATED → Order Control Center + customer  │ pg_cron runs public.process_order_timers()
     informed of the delay                        │ every 5 s on the database server —
180s supervisor + admin alert                     ┘ no browser needs to be open
```
All timings are configurable from **Admin → Settings**. Only the merchant can accept or reject;
support staff can call, record outcomes and (only at the customer's recorded request) cancel.

---

## Stack

- **Frontend:** React 18 + TypeScript + Vite, React Router (hash routing → works on any static host), Leaflet + OpenStreetMap
- **Backend:** Supabase — PostgreSQL (all business logic as `SECURITY DEFINER` functions + Row Level Security), Auth, Storage, Realtime, `pg_cron`
- No server to maintain beyond Supabase; the frontend is static files.

```
souq-el-mantka/
├── supabase/
│   ├── migrations/   5 SQL migrations (schema, helpers, orders engine, follow-up/admin, RLS/cron)
│   ├── seed.sql      categories, Kom Ombo, settings, subscription plans
│   └── tests/        SQL test suite + concurrency tests (run on plain PostgreSQL)
├── src/
│   ├── lib/          supabase client, auth, i18n, cart, notifications, sound, formatting
│   ├── components/   layouts, UI kit, map picker, image upload, …
│   └── pages/        customer/, merchant/, control/, admin/, auth/
└── docs/             SETUP · DEPLOYMENT · ARCHITECTURE · INTEGRATIONS · TESTING
```

## Quick start

```bash
cd souq-el-mantka
npm install
cp .env.example .env        # fill VITE_SUPABASE_URL + VITE_SUPABASE_ANON_KEY
npm run dev                 # http://localhost:5173
```
Database setup, first admin account and production deployment: **[docs/SETUP.md](docs/SETUP.md)** and **[docs/DEPLOYMENT.md](docs/DEPLOYMENT.md)**.

## Implementation status (honest)

| Capability | Status |
|---|---|
| Accounts, roles, RLS, all four apps, order workflow, escalation engine, locking, reports, audit log | ✅ Implemented and tested at database level |
| Phone + password login | ✅ Works with no SMS provider |
| SMS OTP login | ⚙️ Implemented in the UI — needs an SMS provider configured in Supabase Auth |
| In-app notifications (realtime), audible alarm, browser notifications while the app is open | ✅ Implemented |
| Push notifications when the app is closed (Firebase Cloud Messaging) | ❌ Not connected — `push_tokens` table is ready; see [INTEGRATIONS](docs/INTEGRATIONS.md) |
| Phone calls | ✅ Device dialer (`tel:`). ❌ No telephony provider: calls are **never** marked completed automatically — the employee records the real outcome |
| Online payments (Paymob / Fawry …) | ❌ Not connected. Cash on delivery; subscriptions/commissions are collected manually and recorded by the admin. Nothing is ever charged automatically |
| Maps | ✅ OpenStreetMap (no key needed) |
| Image upload | ✅ Supabase Storage (client-side resize to WebP) |

See [docs/TESTING.md](docs/TESTING.md) for exactly what was verified and how.
