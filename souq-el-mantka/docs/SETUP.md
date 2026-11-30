# Setup – from zero to a working marketplace

Time needed: ~20 minutes. You need a free [Supabase](https://supabase.com) account and Node.js 18+.

## 1. Create the Supabase project

1. **New project** → choose the region closest to Egypt (e.g. *Frankfurt – eu-central-1*). Save the database password.
2. **Project Settings → API**: copy the **Project URL** and the **anon public** key.
   The `service_role` key is secret — never put it in the frontend or in `.env`.

## 2. Create the database

### Option A – SQL Editor (no tools needed)
Open **SQL Editor** and run each file **in this order** (copy/paste → Run):

1. `supabase/migrations/20261130000001_schema.sql`
2. `supabase/migrations/20261130000002_core_functions.sql`
3. `supabase/migrations/20261130000003_orders.sql`
4. `supabase/migrations/20261130000004_followup_admin.sql`
5. `supabase/migrations/20261130000005_security_rls.sql`
6. `supabase/seed.sql`

### Option B – Supabase CLI
```bash
npx supabase login
npx supabase link --project-ref <your-project-ref>
npx supabase db push            # applies supabase/migrations
psql "<connection string>" -f supabase/seed.sql
```

### Verify the escalation scheduler
Migration 5 enables `pg_cron` and schedules the order timer every 5 seconds. Check in the SQL editor:
```sql
select jobname, schedule, active from cron.job;
-- souq-order-timers | 5 seconds   | t
-- souq-housekeeping | */5 * * * * | t
select * from cron.job_run_details order by start_time desc limit 5;   -- should show "succeeded"
```
If `cron.job` doesn't exist, enable **Database → Extensions → pg_cron** and re-run the `do $$ … $$` block at
the end of migration 5.

## 3. Configure authentication

**Authentication → Providers → Email:** enabled. **Authentication → Sign In / Providers → "Confirm email": OFF.**

The default `VITE_AUTH_MODE=password` signs users in with **mobile number + password**. Internally the
number is stored as an alias e-mail `2010xxxxxxxx@phone.souq-el-mantka.app` that is never e-mailed —
which is why e-mail confirmation must be off.

**SMS OTP instead (optional):** Authentication → Providers → **Phone** → enable and configure Twilio,
Vonage, MessageBird or Textlocal with your account credentials, then set `VITE_AUTH_MODE=otp`.
Without a configured SMS provider OTP cannot work — keep `password` mode.

**URL configuration:** set *Site URL* to where you deploy the app (e.g. `https://ahmedamgod.github.io/souq/`).

## 4. Run the app locally

```bash
npm install
cp .env.example .env
# edit .env: VITE_SUPABASE_URL=..., VITE_SUPABASE_ANON_KEY=...
npm run dev
```

## 5. Create the first super admin

1. Open the app → **حساب جديد / Register** with your own mobile number.
2. In the Supabase SQL editor run (international format, no `+`):
   ```sql
   select public.bootstrap_super_admin('2010XXXXXXXX');
   ```
3. Sign out/in. **حسابي → لوحة الإدارة** is now visible.

`bootstrap_super_admin` cannot be called from the app (no grant to browser roles); only from the SQL
editor / service role.

## 6. Prepare for launch (Admin dashboard)

1. **المدن والمناطق** – review the two starter Kom Ombo neighbourhoods and add the real areas you serve.
2. **الإعدادات** – check the timers (30 s / 60 s / 180 s), commission rate, support phone.
3. **الاشتراكات والعمولات → الباقات** – set your real plan prices (seeded values are placeholders).
4. **الموظفين والصلاحيات** – each follow-up employee registers in the app, then you add them by phone;
   tick *Supervisor* for whoever must receive the 3-minute alerts.
5. Merchants register from **سجّل محلك**; approve them in **المحلات والموافقات**.

## 7. Day-to-day operation notes

- Merchants must keep the **Orders** page open (phone or tablet, sound on) to hear new orders —
  browsers only play sound after one tap, so the page shows a **تفعيل الصوت** button.
  Without FCM push (not connected) there is no alert when the browser is closed; escalation to the
  control center covers that case.
- The Control Center polls every 5 s and also listens to realtime changes.
