// Detects a newly published version of the app (installed or in the browser).
// Checks version.json on the server: at start, every 2 minutes, and whenever
// the app comes back to the foreground.
import { useEffect, useState } from 'react';

export const APP_VERSION = __APP_VERSION__;
export const APP_BUILD = __APP_BUILD__;
export interface Remote { version: string; build: string; built_at: string }

let remote: Remote | null = null;
let lastCheck: number | null = null;
const subs = new Set<() => void>();
const emit = () => subs.forEach((f) => f());

export async function checkForUpdate(): Promise<boolean> {
  if (!import.meta.env.PROD) return false;
  try {
    const r = await fetch(`${import.meta.env.BASE_URL}version.json?t=${Date.now()}`, { cache: 'no-store' });
    if (r.ok) remote = await r.json();
    lastCheck = Date.now();
    navigator.serviceWorker?.getRegistration().then((reg) => reg?.update()).catch(() => {});
  } catch { /* offline: try later */ }
  emit();
  return !!remote && remote.build !== APP_BUILD;
}

let started = false;
export function startUpdateChecks() {
  if (started) return; started = true;
  checkForUpdate();
  setInterval(checkForUpdate, 2 * 60 * 1000);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') checkForUpdate(); });
}

/** true when version a is newer than b ("2.10.0" > "2.9.3") */
export function isNewer(a: string, b: string) {
  const x = a.split('.').map((n) => parseInt(n, 10) || 0), y = b.split('.').map((n) => parseInt(n, 10) || 0);
  for (let i = 0; i < Math.max(x.length, y.length); i++) { if ((x[i] ?? 0) !== (y[i] ?? 0)) return (x[i] ?? 0) > (y[i] ?? 0); }
  return false;
}

const TRIES = 'souq.updateTries';
export async function applyUpdate() {
  let tries = 0;
  try { tries = Number(sessionStorage.getItem(TRIES) || 0) + 1; sessionStorage.setItem(TRIES, String(tries)); } catch { /* private mode */ }
  try {
    const reg = await navigator.serviceWorker?.getRegistration();
    await reg?.update();
    // second try still old: drop the service worker too, the page then loads straight from the server
    if (tries >= 2) await reg?.unregister();
    const keys = await caches.keys();
    await Promise.all(keys.map((k) => caches.delete(k)));
  } catch { /* ignore */ }
  location.replace(`${location.pathname}?u=${Date.now()}${location.hash}`);
}
if (typeof sessionStorage !== 'undefined') {
  // this build is the newest one we asked for: reset the counter
  try { if (sessionStorage.getItem(TRIES)) setTimeout(() => { if (!(remote && isNewer(remote.version, APP_VERSION))) sessionStorage.removeItem(TRIES); }, 8000); } catch { /* ignore */ }
}

export function useUpdate() {
  const [, force] = useState(0);
  useEffect(() => { const f = () => force((x) => x + 1); subs.add(f); return () => { subs.delete(f); }; }, []);
  const required = !!remote && isNewer(remote.version, APP_VERSION);
  return { available: !!remote && remote.build !== APP_BUILD, required, remote, lastCheck, current: APP_VERSION };
}
