#!/usr/bin/env node
// Applies pending files from supabase/migrations to the live Supabase project,
// recording each one in souq_meta.applied_migrations so nothing runs twice.
// Used by .github/workflows/souq-db-migrations.yml (runs on GitHub, not in the app).
//
// Live mode : SUPABASE_ACCESS_TOKEN + SUPABASE_PROJECT_REF  → Supabase Management API
// Test mode : PSQL="psql -h /tmp -p 5544 -U postgres -d mydb" → local psql
import { readdirSync, readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const DIR = join(dirname(fileURLToPath(import.meta.url)), 'migrations');
// Applied by hand (SQL editor) before automation existed: setup_all.sql (1–5) and update 1.6 (6).
const BASELINE = '20261201000006';
const { SUPABASE_ACCESS_TOKEN: TOKEN, SUPABASE_PROJECT_REF: REF, PSQL } = process.env;

async function sql(query) {
  if (PSQL) {
    const [bin, ...args] = PSQL.split(' ');
    const out = execFileSync(bin, [...args, '-X', '-q', '-t', '-A', '-v', 'ON_ERROR_STOP=1', '-c', query], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
    return out.trim() ? out.trim().split('\n').map((v) => ({ version: v })) : [];
  }
  const res = await fetch(`https://api.supabase.com/v1/projects/${REF}/database/query`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${TOKEN}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ query }),
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`HTTP ${res.status}: ${text.slice(0, 2000)}`);
  try { return JSON.parse(text); } catch { return []; }
}

async function main() {
  if (!PSQL && (!TOKEN || !REF)) {
    console.error('Missing SUPABASE_ACCESS_TOKEN or SUPABASE_PROJECT_REF (add the token in GitHub → Settings → Secrets → Actions).');
    process.exit(1);
  }
  const files = readdirSync(DIR).filter((f) => /^\d{14}_.+\.sql$/.test(f)).sort();

  // first run: create the tracking table and record the baseline
  await sql(`
    create schema if not exists souq_meta;
    revoke all on schema souq_meta from public, anon, authenticated;
    create table if not exists souq_meta.applied_migrations (version text primary key, name text not null, applied_at timestamptz not null default now());
    insert into souq_meta.applied_migrations(version, name)
    select v, 'baseline (applied manually)' from unnest(array[${files.filter((f) => f.slice(0, 14) <= BASELINE).map((f) => `'${f.slice(0, 14)}'`).join(',')}]) v
    where not exists (select 1 from souq_meta.applied_migrations)
    on conflict do nothing;`);

  const done = new Set((await sql('select version from souq_meta.applied_migrations order by version')).map((r) => r.version));
  const pending = files.filter((f) => !done.has(f.slice(0, 14)));
  if (!pending.length) { console.log('✓ Database is up to date (' + done.size + ' migrations).'); return; }

  for (const f of pending) {
    const body = readFileSync(join(DIR, f), 'utf8');
    process.stdout.write(`→ applying ${f} ... `);
    // one transaction per file: either the whole update is applied and recorded, or nothing
    await sql(`begin;\n${body}\n;insert into souq_meta.applied_migrations(version, name) values ('${f.slice(0, 14)}', '${f.replace(/'/g, "''")}');\ncommit;`);
    console.log('done');
  }
  console.log(`✓ Applied ${pending.length} migration(s).`);
}

main().catch((e) => { console.error('✗ Migration failed:', e.message); process.exit(1); });
