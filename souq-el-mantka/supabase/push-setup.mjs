#!/usr/bin/env node
// One-time setup of phone notifications (Web Push) for the live project.
// Runs on GitHub after the migrations (souq-db-migrations.yml). If the keys are
// already in place it does nothing. Otherwise it generates, here on GitHub:
//   * the VAPID key pair (identifies our server to Google / Apple push services)
//   * the shared secret the database uses to call the send-push function
// and stores them: Edge Function secrets (private) + souq_meta.push_config (private)
// + app_settings 'push'.vapid_public (public key, the app needs it to subscribe).
// No key is ever printed.
import { createECDH, randomBytes } from 'node:crypto';

const { SUPABASE_ACCESS_TOKEN: TOKEN, SUPABASE_PROJECT_REF: REF } = process.env;
const API = `https://api.supabase.com/v1/projects/${REF}`;
const H = { Authorization: `Bearer ${TOKEN}`, 'Content-Type': 'application/json' };

async function call(path, init = {}) {
  const res = await fetch(API + path, { ...init, headers: H });
  const text = await res.text();
  if (!res.ok) throw new Error(`${init.method ?? 'GET'} ${path}: HTTP ${res.status} ${text.slice(0, 300)}`);
  try { return JSON.parse(text); } catch { return null; }
}
const sql = (query) => call('/database/query', { method: 'POST', body: JSON.stringify({ query }) });
const lit = (s) => `'${String(s).replace(/'/g, "''")}'`;
const b64url = (buf) => Buffer.from(buf).toString('base64url');

async function main() {
  if (!TOKEN || !REF) { console.error('Missing SUPABASE_ACCESS_TOKEN / SUPABASE_PROJECT_REF'); process.exit(1); }
  const names = new Set(((await call('/secrets')) ?? []).map((s) => s.name));
  const [db] = (await sql(`select
      exists (select 1 from souq_meta.push_config where hook_secret is not null) as hook,
      coalesce((select value ->> 'vapid_public' from public.app_settings where key = 'push'), '') <> '' as vapid`)) ?? [];
  const ready = names.has('VAPID_PRIVATE_KEY') && names.has('VAPID_PUBLIC_KEY') && names.has('PUSH_HOOK_SECRET') && db?.hook && db?.vapid;
  if (ready) { console.log('✓ Push keys already configured.'); return; }

  console.log('→ generating push keys (first setup or incomplete) ...');
  const ecdh = createECDH('prime256v1');
  ecdh.generateKeys();
  const pub = b64url(ecdh.getPublicKey());
  let priv = ecdh.getPrivateKey();
  if (priv.length < 32) priv = Buffer.concat([Buffer.alloc(32 - priv.length), priv]);
  const privB64 = b64url(priv);
  const hook = randomBytes(32).toString('hex');

  await call('/secrets', { method: 'POST', body: JSON.stringify([
    { name: 'VAPID_PUBLIC_KEY', value: pub },
    { name: 'VAPID_PRIVATE_KEY', value: privB64 },
    { name: 'PUSH_HOOK_SECRET', value: hook },
  ]) });
  await sql(`
    update souq_meta.push_config set hook_secret = ${lit(hook)}, updated_at = now() where id = 1;
    insert into public.app_settings(key, value, description)
    values ('push', jsonb_build_object('vapid_public', ${lit(pub)}), 'Web Push public key (phone notifications)')
    on conflict (key) do update set value = public.app_settings.value || excluded.value, updated_at = now();
    -- old subscriptions were made with another key: they can't receive anymore
    delete from public.push_tokens where p256dh is not null;`);
  console.log('✓ Push keys stored (function secrets + database).');
}

main().catch((e) => { console.error('✗ Push setup failed:', e.message); process.exit(1); });
