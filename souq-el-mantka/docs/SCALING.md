# Scaling notes (load test, Dec 2026)

Scenario (`supabase/tests/scale/generate.sql`): 50k customers, 500 shops, 25k products, 30 couriers,
2,000 orders/day for a year (730k orders, 1.8M items, 4.4M status rows, 5.1M notifications, 20k posts).
Run it on a throw-away local DB (never on production), then `bench.sql`.

| | size |
|---|---|
| whole DB after 1 year | 3.2 GB (2.3 GB with 90-day notification retention) |
| per order, all tables | ~4.4 KB (~3 KB without notifications) |
| notifications | was 38% of the DB → retention in migration 12 |

Timings after migration 12 (local, 4 vCPU): admin orders page 0.3 ms (was > 2 min because RLS
called owns_shop()/is_support() per row), courier deliveries 6 ms (was 446 ms), admin dashboard 0.7 s
(was 2.3 s), couriers overview 1.1 s, merchant dashboard 165 ms, everything customer-facing < 2 ms,
`process_order_timers` 0.3 ms.

Rules for new policies: wrap `auth.uid()`, `is_admin()`, `is_support()` in `(select …)`, and use
`shop_id in (select public.my_shop_ids())` instead of `owns_shop(shop_id)`. Test 70 enforces it.
