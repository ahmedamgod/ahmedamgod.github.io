// Phone notifications that work while the app is closed (Web Push).
// The device subscribes with our server's public key; the endpoint is saved in
// push_tokens (register_push) and the database pushes every new notification.
import { rpc, supabase } from './supabase';

export type PushState = 'unsupported' | 'need-install' | 'denied' | 'off' | 'on' | 'not-ready';
const FLAG = 'souq.push';

export const isIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const standalone = () => window.matchMedia?.('(display-mode: standalone)').matches || (navigator as unknown as { standalone?: boolean }).standalone === true;

export function pushSupported() {
  return 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
}
/** this device already gets phone notifications (so the in-page browser popup is not needed) */
export function pushActiveHere() {
  try { return localStorage.getItem(FLAG) === '1' && Notification.permission === 'granted'; } catch { return false; }
}
function setFlag(on: boolean) { try { if (on) localStorage.setItem(FLAG, '1'); else localStorage.removeItem(FLAG); } catch { /* private mode */ } }

async function registration() {
  const r = await navigator.serviceWorker.getRegistration();
  if (r) return r;
  return Promise.race([navigator.serviceWorker.ready, new Promise<never>((_, rej) => setTimeout(() => rej(new Error('NO_SW')), 8000))]);
}

async function vapidKey(): Promise<string | null> {
  const { data } = await supabase.from('app_settings').select('value').eq('key', 'push').maybeSingle();
  return ((data?.value as { vapid_public?: string } | undefined)?.vapid_public) || null;
}

function keyBytes(b64: string) {
  const s = atob(b64.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (b64.length % 4)) % 4));
  return Uint8Array.from(s, (c) => c.charCodeAt(0));
}

async function save(sub: PushSubscription) {
  const j = sub.toJSON() as { endpoint: string; keys?: { p256dh?: string; auth?: string } };
  await rpc('register_push', { p_endpoint: j.endpoint, p_p256dh: j.keys?.p256dh, p_auth: j.keys?.auth, p_user_agent: navigator.userAgent });
  setFlag(true);
}

export async function pushState(): Promise<PushState> {
  if (isIOS() && !standalone()) return 'need-install';
  if (!pushSupported()) return 'unsupported';
  if (Notification.permission === 'denied') return 'denied';
  if (!(await vapidKey())) return 'not-ready';
  if (Notification.permission !== 'granted') return 'off';
  try {
    const sub = await (await registration()).pushManager.getSubscription();
    return sub && pushActiveHere() ? 'on' : 'off';
  } catch { return 'off'; }
}

/** ask permission, subscribe and save (must run from a tap) */
export async function enablePush(): Promise<PushState> {
  if (!pushSupported()) return isIOS() ? 'need-install' : 'unsupported';
  const perm = await Notification.requestPermission();
  if (perm !== 'granted') return perm === 'denied' ? 'denied' : 'off';
  const key = await vapidKey();
  if (!key) return 'not-ready';
  const reg = await registration();
  let sub = await reg.pushManager.getSubscription();
  const want = keyBytes(key);
  // a subscription made with an old server key can't receive: replace it
  if (sub) {
    const had = sub.options?.applicationServerKey ? new Uint8Array(sub.options.applicationServerKey) : null;
    if (had && (had.length !== want.length || had.some((v, i) => v !== want[i]))) { await sub.unsubscribe(); sub = null; }
  }
  if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: want });
  await save(sub);
  return 'on';
}

export async function disablePush() {
  setFlag(false);
  try {
    const sub = await (await registration()).pushManager.getSubscription();
    if (sub) { await rpc('unregister_push', { p_endpoint: sub.endpoint }).catch(() => {}); await sub.unsubscribe(); }
  } catch { /* ignore */ }
}

/** on app start: keep this device's subscription saved for the signed-in user */
export async function refreshPush() {
  try {
    if (!pushSupported() || Notification.permission !== 'granted' || !pushActiveHere()) return;
    const reg = await registration();
    const sub = await reg.pushManager.getSubscription();
    if (sub) await save(sub); else await enablePush();
  } catch { /* offline: next launch */ }
}

export const sendTestPush = () => rpc<number>('send_test_push');
