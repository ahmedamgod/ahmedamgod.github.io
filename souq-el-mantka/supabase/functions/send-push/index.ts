// Souq El Mantka: relays a notification to the user's phones (Web Push).
// Called by the database (trigger on notifications, through pg_net). It holds no
// secrets and reads no data: the trigger sends the phones' subscriptions, the
// message and the VAPID key pair (kept in the private souq_meta schema).
// Phones that are gone (uninstalled / notifications turned off) are answered in
// "gone" and the database deletes them (process_push_cleanup).
import webpush from 'npm:web-push@3.6.7';

interface Sub { id: number; endpoint: string; p256dh: string; auth: string }
interface Msg { title: string; body: string; url: string; tag: string; urgent: boolean; type: string }

Deno.serve(async (req) => {
  if (req.method !== 'POST') return new Response('method', { status: 405 });
  let input: { subs?: Sub[]; msg?: Msg; vapid?: { public?: string; private?: string } };
  try { input = await req.json(); } catch { return new Response('bad json', { status: 400 }); }
  const subs = (input.subs ?? []).filter((s) => typeof s?.endpoint === 'string' && s.endpoint.startsWith('https://')).slice(0, 20);
  const msg = input.msg;
  const vapid = input.vapid;
  if (!vapid?.public || !vapid?.private) return new Response('no keys', { status: 400 });
  if (!msg || !subs.length) return Response.json({ souq_push: 1, sent: 0, gone: [] });

  const options = {
    vapidDetails: { subject: 'https://ahmedamgod.github.io/souq/', publicKey: vapid.public, privateKey: vapid.private },
    TTL: msg.urgent ? 3600 : 86400,
    urgency: (msg.urgent ? 'high' : 'normal') as 'high' | 'normal',
  };
  const payload = JSON.stringify({ title: String(msg.title ?? '').slice(0, 200), body: String(msg.body ?? '').slice(0, 500),
    url: msg.url, tag: msg.tag, urgent: !!msg.urgent, type: msg.type });
  const gone: number[] = [];
  const errors: string[] = [];
  let sent = 0;
  await Promise.all(subs.map(async (s) => {
    try {
      await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, payload, options);
      sent++;
    } catch (e) {
      const code = (e as { statusCode?: number }).statusCode;
      if (code === 404 || code === 410) gone.push(s.id);
      else errors.push(String(code ?? (e as Error).message).slice(0, 160));
    }
  }));
  return Response.json({ souq_push: 1, sent, gone, errors });
});
