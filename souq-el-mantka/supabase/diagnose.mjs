#!/usr/bin/env node
// Read-only health check of the live database (run from GitHub Actions:
// "Souq DB diagnose"). Runs the app's main queries as a visitor (anon) and as
// a signed-in user, inside a transaction that is rolled back, and prints the
// latest Postgres errors. Changes nothing.
const { SUPABASE_ACCESS_TOKEN: TOKEN, SUPABASE_PROJECT_REF: REF } = process.env;
const api = (path, init = {}) => fetch(`https://api.supabase.com/v1/projects/${REF}${path}`,
  { ...init, headers: { Authorization: `Bearer ${TOKEN}`, 'Content-Type': 'application/json', ...(init.headers || {}) } });

const CHECK = `
begin;
create function pg_temp.try(p_role text, p_uid uuid, p_sql text) returns text language plpgsql as $f$
declare r text; t0 timestamptz := clock_timestamp(); me text := current_user;
begin
  perform set_config('request.jwt.claims', case when p_uid is null then '{"role":"anon"}' else json_build_object('sub', p_uid, 'role', 'authenticated')::text end, true);
  perform set_config('role', p_role, true);
  begin execute 'select coalesce((' || p_sql || ')::text, ''null'')' into r;
  exception when others then r := 'ERROR ' || sqlstate || ': ' || sqlerrm; end;
  perform set_config('role', me, true);
  return left(r, 300) || '  (' || round(extract(epoch from clock_timestamp() - t0) * 1000) || ' ms)';
end $f$;
with u as (select (select user_id from public.user_roles where role = 'super_admin' order by created_at limit 1) adm,
                  (select user_id from public.user_roles where role = 'customer' order by created_at desc limit 1) cust)
select x.label, x.res from u, lateral (values
  ('db: categories / cities / shops / approved', (select count(*) from public.categories)::text || ' / ' || (select count(*) from public.cities) || ' / ' || (select count(*) from public.shops) || ' / ' || (select count(*) from public.shops where status = 'approved')),
  ('anon categories', pg_temp.try('anon', null, 'select count(*) from public.categories')),
  ('anon cities', pg_temp.try('anon', null, 'select count(*) from public.cities')),
  ('anon shops', pg_temp.try('anon', null, 'select count(*) from public.shops')),
  ('anon shops+is_open_now', pg_temp.try('anon', null, 'select count(*) from (select public.is_open_now(s) from public.shops s) x')),
  ('anon settings', pg_temp.try('anon', null, 'select count(*) from public.app_settings')),
  ('anon posts', pg_temp.try('anon', null, 'select count(*) from public.posts')),
  ('customer categories', pg_temp.try('authenticated', u.cust, 'select count(*) from public.categories')),
  ('customer shops', pg_temp.try('authenticated', u.cust, 'select count(*) from public.shops')),
  ('customer my_roles', pg_temp.try('authenticated', u.cust, 'select public.my_roles()')),
  ('customer profile', pg_temp.try('authenticated', u.cust, 'select count(*) from public.profiles')),
  ('customer orders', pg_temp.try('authenticated', u.cust, 'select count(*) from public.orders')),
  ('customer notifications', pg_temp.try('authenticated', u.cust, 'select count(*) from public.notifications')),
  ('admin categories', pg_temp.try('authenticated', u.adm, 'select count(*) from public.categories')),
  ('admin shops', pg_temp.try('authenticated', u.adm, 'select count(*) from public.shops')),
  ('admin orders', pg_temp.try('authenticated', u.adm, 'select count(*) from public.orders')),
  ('admin dashboard', pg_temp.try('authenticated', u.adm, 'select public.admin_dashboard() ->> ''orders_total''')),
  ('policies', (select string_agg(tablename || '.' || policyname || ': ' || coalesce(qual, '') , E'\\n') from pg_policies where tablename in ('categories','shops','cities')))
) x(label, res);
`;

async function main() {
  if (!TOKEN || !REF) { console.error('Missing SUPABASE_ACCESS_TOKEN / SUPABASE_PROJECT_REF'); process.exit(1); }
  const health = await api('/health?services=db&services=rest&services=auth');
  console.log('== project health', health.status, (await health.text()).slice(0, 600));
  const res = await api('/database/query', { method: 'POST', body: JSON.stringify({ query: CHECK + '\nrollback;' }) });
  const text = await res.text();
  console.log('\n== checks (HTTP ' + res.status + ')');
  try { for (const r of JSON.parse(text)) console.log(`${r.label.padEnd(42)} ${r.res}`); } catch { console.log(text.slice(0, 3000)); }
  const end = new Date(), start = new Date(end - 6 * 3600e3);
  for (const [name, q] of [
    ['postgres errors (6h)', "select timestamp, event_message from postgres_logs where parsed.error_severity in ('ERROR','FATAL','PANIC') order by timestamp desc limit 25"],
    ['API 4xx/5xx (6h)', "select timestamp, r.status_code, req.method, req.path from edge_logs cross join unnest(metadata) m cross join unnest(m.response) r cross join unnest(m.request) req where r.status_code >= 400 order by timestamp desc limit 25"],
  ]) {
    const l = await api(`/analytics/endpoints/logs.all?iso_timestamp_start=${start.toISOString()}&iso_timestamp_end=${end.toISOString()}&sql=${encodeURIComponent(q)}`);
    console.log(`\n== ${name} (HTTP ${l.status})\n` + (await l.text()).slice(0, 6000));
  }
}
main().catch((e) => { console.error(e); process.exit(1); });
