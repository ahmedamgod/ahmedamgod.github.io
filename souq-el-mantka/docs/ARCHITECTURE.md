# Architecture

```
 Browser (React SPA, Arabic RTL / English)
   │  supabase-js (anon key + user JWT)
   ▼
 Supabase
   ├─ Auth ............ phone+password (alias e-mail) or SMS OTP
   ├─ PostgREST ....... tables (read, RLS-filtered) + RPC functions (all writes with business rules)
   ├─ Realtime ........ orders, notifications, order_escalations
   ├─ Storage ......... bucket "media" (public read, write only into <user-id>/…)
   └─ PostgreSQL
        ├─ RLS on every table
        ├─ SECURITY DEFINER functions = the "backend API"
        └─ pg_cron → process_order_timers() every 5 s, process_housekeeping() every 5 min
```

## Roles

| Role (`user_roles.role`) | Access |
|---|---|
| `customer` | everyone on sign-up; own profile, orders, favorites, reviews, tickets |
| `merchant` | granted by `register_merchant`; own merchant row, shops, products, inventory, coupons, orders of own shops |
| `support` | granted by admin + active `support_employees` row (`is_supervisor` flag for supervisors); control center |
| `super_admin` | everything; bootstrapped via SQL |

Helper functions used inside policies: `is_admin()`, `is_support()`, `is_supervisor()`, `owns_shop()`,
`can_view_order()`.

## Data model (main tables)

`profiles, user_roles, cities, neighborhoods, categories, merchants, shops, products, product_images,
inventory, orders, order_items, order_status_history, order_activity, order_escalations,
support_employees, employee_assignments, call_attempts, follow_up_notes, subscription_plans,
subscriptions, payments, commissions, coupons, reviews, favorites, notifications, push_tokens,
advertisements, support_tickets, app_settings, audit_logs`

## Order state machine

Enforced in `order_transition_allowed()` and executed only by `_change_order_status()`; a trigger
rejects any status change made outside it.

| From | To | Who |
|---|---|---|
| PENDING | ESCALATED | system (timer) |
| PENDING / ESCALATED | ACCEPTED, REJECTED | **merchant only** |
| PENDING / ESCALATED | CANCELLED | customer; support (only after a recorded *customer requested cancel* call); admin |
| ACCEPTED | PREPARING, CANCELLED | merchant |
| PREPARING | READY, CANCELLED | merchant |
| READY | OUT_FOR_DELIVERY (delivery only), COMPLETED | merchant |
| OUT_FOR_DELIVERY | COMPLETED | merchant |
| any non-final | CANCELLED | admin (audited) |

Side effects: stock reserved at placement and restored on REJECTED/CANCELLED; coupon usage restored;
escalation auto-resolved on ACCEPTED/REJECTED/CANCELLED; commission row created on COMPLETED;
customer/merchant/employee notifications; history row for every change.

## Order placement (`place_order`)

- Idempotency: client sends `client_request_id` (UUID per checkout attempt); unique
  `(customer_id, client_request_id)` → retries and double-taps return the original order.
- Prices, discounts, delivery fee, totals and commission rate are computed **only** on the server.
- Validates: shop approved + merchant approved + open now (Africa/Cairo working hours), delivery/pickup
  offered, address, products belong to the shop, availability, stock (rows locked in a stable order),
  min order, coupon rules, per-customer limit of open orders, cannot order from own shop.

## Escalation engine (`process_order_timers`)

Runs every 5 s; rows claimed with `FOR UPDATE SKIP LOCKED`; each step stamps its own column so it
fires once (`reminder_sent_at`, `escalated_at`, `supervisor_notified_at`). Times are measured from
`orders.created_at` using the DB clock. Settings: `app_settings.order_timers`.

1. `reminder_seconds` (30): critical notification to merchant.
2. `escalation_seconds` (60): status → ESCALATED, `order_escalations` row, notify all active support
   staff, notify customer of the delay, notify merchant they can still respond.
3. `supervisor_seconds` (180): escalation level → supervisor, notify supervisors + admins.
4. Expired employee locks are released.

## Follow-up locking

`support_claim_order` locks the escalation row (`FOR UPDATE`), refuses if another employee holds an
unexpired lock (`ORDER_LOCKED_BY:<name>`), otherwise assigns and sets `lock_expires_at = now() +
lock_minutes`. Each logged call extends the lock. Supervisors may force a take-over or assign.
Every assignment/release is kept in `employee_assignments`.

`support_log_call` records: employee id (from the JWT), server timestamp, phone number resolved on the
server, target, outcome, notes. `provider_call_id/provider_status` stay NULL until a telephony
provider exists — the system never infers that a call happened.

## Merchant performance score

`merchant_performance(from)` (admin/support: all shops; merchant: own shop):
avg response seconds, accepted %, rejected %, unanswered (escalated, never answered), late
(> escalation time). Score = 40·speed + 35·answered + 15·on-time + 10·acceptance.
Levels: **excellent** (avg ≤ ½ escalation time, ≤5 % unanswered, ≤10 % late), **good** (avg ≤ escalation
time, ≤15 % unanswered), **slow** (avg ≤ 3× escalation time, ≤30 % unanswered), else **unreliable**.

## Security checklist

- RLS enabled on all 32 tables; orders and money tables have **no** client write policies.
- `EXECUTE` revoked from `anon/authenticated` on all functions; only the public API is granted.
  Internal helpers (`_notify`, `_change_order_status`, …) are not callable from the browser.
- Column guards (triggers) stop merchants from self-approving, featuring, editing ratings/commission or
  sponsorship, and users from un-suspending themselves or changing their login phone.
- Monetary columns of an order are immutable after creation.
- Customer personal data: merchants see only the name/phone/address snapshot on their own orders;
  profiles are private (self + admin).
- Admin actions are written to `audit_logs` (explicitly and via triggers on config tables).
- Passwords are handled by Supabase Auth (bcrypt); no secret keys in the frontend.
- Storage: users can only write inside their own folder; images are size/type-restricted.
