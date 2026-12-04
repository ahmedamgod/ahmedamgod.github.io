// Souq El Mantka: relays a notification to the user's phones (Web Push).
// Called only by the database (trigger on notifications, through pg_net) with
// the shared x-souq-secret. It needs no database access: the trigger sends the
// subscriptions with the message. Expired phones are answered in "gone" and the
// database deletes them (process_push_cleanup).
// Secrets (set once by the GitHub workflow): VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, PUSH_HOOK_SECRET.
import webpush from 'npm:web-push@3.6.7';

const PUBLIC = Deno.env.get('VAPID_PUBLIC_KEY') ?? '';
const PRIVATE = Deno.env.get('VAPID_PRIVATE_KEY') ?? '';
const SECRET = Deno.env.get('PUSH_HOOK_SECRET') ?? '';
webpush.setVapidDetails('https://ahmedamgod.github.io/souq/', PUBLIC, PRIVATE);

interface Sub { id: number; endpoint: string; p256dh: string; auth: string }
interface Msg { title: string; body: string; url: string; tag: string; urgent: boolean; type: string }

function sameSecret(a: string, b: string) {
  if (!a || a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}

Deno.serve(async (req) => {
  if (req.method !== 'POST') return new Response('method', { status: 405 });
  if (!SECRET || !PRIVATE || !sameSecret(req.headers.get('x-souq-secret') ?? '', SECRET)) return new Response('forbidden', { status: 403 });
  let input: { subs?: Sub[]; msg?: Msg };
  try { input = await req.json(); } catch { return new Response('bad json', { status: 400 }); }
  const subs = (input.subs ?? []).slice(0, 20);
  const msg = input.msg;
  if (!msg || !subs.length) return Response.json({ souq_push: 1, sent: 0, gone: [] });

  const payload = JSON.stringify({ title: msg.title, body: msg.body, url: msg.url, tag: msg.tag, urgent: !!msg.urgent, type: msg.type });
  const gone: number[] = [];
  let sent = 0;
  const errors: string[] = [];
  await Promise.all(subs.map(async (s) => {
    try {
      await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, payload,
        { TTL: msg.urgent ? 3600 : 86400, urgency: msg.urgent ? 'high' : 'normal' });
      sent++;
    } catch (e) {
      const code = (e as { statusCode?: number }).statusCode;
      if (code === 404 || code === 410 || code === 403) gone.push(s.id);
      else errors.push(String(code ?? (e as Error).message).slice(0, 120));
    }
  }));
  return Response.json({ souq_push: 1, sent, gone, errors });
});
