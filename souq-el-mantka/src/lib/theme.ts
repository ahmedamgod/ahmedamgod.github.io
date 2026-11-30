import { useEffect, useState } from 'react';

export type ThemePref = 'auto' | 'light' | 'dark';
const KEY = 'souq.theme';
const mq = () => window.matchMedia('(prefers-color-scheme: dark)');

export function getThemePref(): ThemePref {
  try { const v = localStorage.getItem(KEY); if (v === 'light' || v === 'dark') return v; } catch { /* ignore */ }
  return 'auto';
}
export const resolvedTheme = (p = getThemePref()): 'light' | 'dark' => (p === 'auto' ? (mq().matches ? 'dark' : 'light') : p);

export function applyTheme(p: ThemePref) {
  const d = document.documentElement;
  if (p === 'auto') d.removeAttribute('data-theme'); else d.setAttribute('data-theme', p);
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', resolvedTheme(p) === 'dark' ? '#0e2a23' : '#123C32');
}

const subs = new Set<() => void>();
export function setThemePref(p: ThemePref) {
  try { if (p === 'auto') localStorage.removeItem(KEY); else localStorage.setItem(KEY, p); } catch { /* ignore */ }
  applyTheme(p); subs.forEach((f) => f());
}

export function initTheme() {
  applyTheme(getThemePref());
  mq().addEventListener?.('change', () => { if (getThemePref() === 'auto') { applyTheme('auto'); subs.forEach((f) => f()); } });
}

export function useTheme() {
  const [, force] = useState(0);
  useEffect(() => { const f = () => force((x) => x + 1); subs.add(f); return () => { subs.delete(f); }; }, []);
  return { pref: getThemePref(), resolved: resolvedTheme(), set: setThemePref };
}
