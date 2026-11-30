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

export async function applyUpdate() {
  try {
    const reg = await navigator.serviceWorker?.getRegistration();
    await reg?.update();
    const keys = await caches.keys();
    await Promise.all(keys.map((k) => caches.delete(k)));
  } catch { /* ignore */ }
  location.reload();
}

export function useUpdate() {
  const [, force] = useState(0);
  useEffect(() => { const f = () => force((x) => x + 1); subs.add(f); return () => { subs.delete(f); }; }, []);
  return { available: !!remote && remote.build !== APP_BUILD, remote, lastCheck, current: APP_VERSION };
}
