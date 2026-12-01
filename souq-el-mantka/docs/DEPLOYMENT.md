# Deployment

The frontend is a static single-page app (hash routing), so it runs on any static host.
All server logic lives in Supabase.

## Environment variables (build time)

| Variable | Required | Notes |
|---|---|---|
| `VITE_SUPABASE_URL` | ✅ | `https://<ref>.supabase.co` |
| `VITE_SUPABASE_ANON_KEY` | ✅ | public anon key (safe in the browser; RLS enforces security) |
| `VITE_AUTH_MODE` | – | `password` (default) or `otp` (needs SMS provider) |
| `VITE_PHONE_EMAIL_DOMAIN` | – | alias domain for phone accounts. **Don't change after launch** or existing users can't log in |

Never put the `service_role` key, SMS, payment or FCM secrets in `VITE_*` variables.

## Option 1 – GitHub Pages (this repository: `ahmedamgod.github.io/souq/`)

```bash
cd souq-el-mantka
cp .env.example .env     # fill in real values
npm ci
npm run build:pages      # builds into ../souq with base /souq/
cd .. && git add souq && git commit -m "Deploy Souq El Mantka" && git push
```
The app is then served at `https://ahmedamgod.github.io/souq/`. Set the same URL as *Site URL* in
Supabase Auth.

## Option 2 – Vercel / Netlify / Cloudflare Pages

- Root directory: `souq-el-mantka`
- Build command: `npm run build`
- Output directory: `dist`
- Add the environment variables above in the host's dashboard.

## Database changes

New changes go into a new file in `supabase/migrations/` (timestamp prefix) and are applied with
`npx supabase db push` (or the SQL editor). Run `npm run test:db` locally first (see TESTING.md).

## If pg_cron is unavailable

The escalation engine is the idempotent function `public.process_order_timers()`. pg_cron (enabled by
migration 5) is the primary scheduler. Any other server-side scheduler can call it instead, e.g. a
Supabase Edge Function on a schedule, or a cron job running:
```bash
curl -X POST "$SUPABASE_URL/rest/v1/rpc/process_order_timers" \
  -H "apikey: $SERVICE_ROLE_KEY" -H "Authorization: Bearer $SERVICE_ROLE_KEY"
```
The Control Center page also calls it every 5 s as an extra safety net, but it must not be the only
driver.

## Backups & monitoring

- Supabase Pro includes daily backups / PITR; on the free tier export regularly (`pg_dump`).
- Watch `cron.job_run_details` for failed runs and the Admin dashboard's *delayed orders* counter.

## Automatic database migrations (GitHub Actions)

`.github/workflows/souq-db-migrations.yml` runs `supabase/apply-migrations.mjs` whenever a new file in
`souq-el-mantka/supabase/migrations/` reaches `main` (and on demand from the Actions tab). It applies only
the files not yet recorded in `souq_meta.applied_migrations`, each in its own transaction, through the
Supabase Management API. One-time setup: create a personal access token at
supabase.com/dashboard/account/tokens and save it as the repository secret `SUPABASE_ACCESS_TOKEN`.
Migrations must be idempotent (`if not exists`, `create or replace`, `drop … if exists`).
