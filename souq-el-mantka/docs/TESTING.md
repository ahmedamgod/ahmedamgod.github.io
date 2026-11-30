# Testing

## 1. Database test suite (business rules, security, escalation)

Runs all migrations + seed on a throw-away **plain PostgreSQL 15/16** database, using a small shim
(`supabase/tests/00_supabase_shim.sql`) that emulates Supabase's `anon/authenticated/service_role`
roles, `auth.uid()`, `auth.users`, storage schema and the realtime publication. Tests execute as the
real API roles with RLS enforced.

```bash
# any local PostgreSQL (superuser) — example with a local socket
PGHOST=/tmp PGPORT=5432 npm run test:db
```

`10_order_lifecycle.sql` (64 assertions) covers:
- sign-up trigger, roles, super-admin bootstrap, support/supervisor setup
- merchant registration → pending → admin approval; merchant cannot self-approve or sponsor
- RLS isolation: customers/merchants can't see or touch others' orders, products, escalations
- server-side pricing (client-sent prices ignored), delivery fee, stock reservation, min order, coupons
- idempotent submission, direct status updates blocked (RLS + trigger)
- timers: no reminder before 30 s, one reminder at 30 s, one escalation at 60 s, customer delay
  notice, support notified, supervisor + admin (not regular staff) alerted at 180 s
- control center: claim required to log calls, lock blocks a second employee, lock expiry releases,
  outcome/target validation, verbal confirmation does **not** accept, support can never accept,
  cancel only after a recorded customer request
- merchant accept → escalation auto-resolved; invalid transitions rejected; full flow to COMPLETED;
  7 history rows; commission 5 % on completion; review → shop rating
- cancellation restores stock; suspended users blocked and can't un-suspend themselves
- internal functions not executable from the API; reports, dashboards, settings validation, audit log,
  subscription request → manual activation → revenue

`run_concurrency.sh`:
- 10 parallel identical submissions (same idempotency key) → exactly 1 order
- 2 employees claiming the same order simultaneously → exactly 1 gets the lock, 1 open assignment

## 2. Frontend checks

- `npm run typecheck` / `npm run build` — strict TypeScript, production build.
- UI smoke tests were run with Playwright against the production build with **stubbed API responses
  inside the test** (home AR/EN, login, cart, category, protected-route redirect, merchant orders,
  control center, admin overview; phone + desktop widths; RTL direction; no horizontal overflow; no
  runtime errors).

## 3. Not yet verified (do this on staging before launch)

The full browser ↔ hosted Supabase round trip (Auth sign-up, PostgREST queries, Realtime events,
Storage upload, pg_cron on Supabase) could not be executed in the build environment. Recommended
manual acceptance run on a staging project:

1. Register customer A, merchant M, employees E1/E2 (E2 supervisor); bootstrap an admin.
2. M registers a shop → admin approves → M adds 2 products with images and stock.
3. A orders → M's dashboard rings within ~1 s → **don't respond**.
4. ~30 s: M gets the reminder. ~60 s: order appears in E1's control center (red), A sees "delayed".
5. E1 claims; E2 sees "locked by E1"; E1 calls (dialer opens), records *merchant no answer*.
6. ~180 s: E2 + admin get the supervisor alert. M accepts → escalation resolved everywhere.
7. M moves the order to COMPLETED → A reviews → admin sees commission due → settles it.
8. Check `select * from cron.job_run_details order by start_time desc limit 5;`.
