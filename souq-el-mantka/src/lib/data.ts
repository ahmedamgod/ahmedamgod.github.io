import { useCallback, useEffect, useRef, useState } from 'react';
import { supabase } from './supabase';
import type { Category, City, Neighborhood, Timers } from './types';

/** Pull-to-refresh bus: mounted data hooks register a silent reload. */
const refreshers = new Set<() => Promise<unknown>>();
export function useRefreshable(fn: () => Promise<unknown>) {
  const ref = useRef(fn); ref.current = fn;
  useEffect(() => { const f = () => ref.current(); refreshers.add(f); return () => { refreshers.delete(f); }; }, []);
}
export async function refreshAll() {
  Object.keys(cache).forEach((k) => { cache[k] = undefined; });
  await Promise.allSettled([...refreshers].map((f) => f()));
}

/** tiny fetch hook: const { data, loading, error, reload } = useQuery(fn, deps) */
export function useQuery<T>(fn: () => Promise<T>, deps: unknown[] = []) {
  const [data, setData] = useState<T | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const run = useCallback(fn, deps);
  const reload = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try { setData(await run()); setError(null); }
    catch (e) { setError(e instanceof Error ? e.message : String(e)); }
    finally { setLoading(false); }
  }, [run]);
  useEffect(() => { reload(); }, [reload]);
  useRefreshable(() => reload(true));
  return { data, loading, error, reload, setData };
}

const cache: Record<string, Promise<unknown> | undefined> = {};
function cached<T>(key: string, fn: () => Promise<T>): Promise<T> {
  if (!cache[key]) cache[key] = fn().catch((e) => { cache[key] = undefined; throw e; });
  return cache[key] as Promise<T>;
}
export const invalidate = (key: string) => { cache[key] = undefined; };

export const getCategories = () => cached('categories', async () => {
  const { data, error } = await supabase.from('categories').select('*').eq('is_active', true).order('sort_order');
  if (error) throw new Error(error.message);
  return data as Category[];
});
export const getCities = () => cached('cities', async () => {
  const { data, error } = await supabase.from('cities').select('*').eq('is_active', true).order('name_ar');
  if (error) throw new Error(error.message);
  return data as City[];
});
export const getNeighborhoods = () => cached('neighborhoods', async () => {
  const { data, error } = await supabase.from('neighborhoods').select('*').eq('is_active', true).order('name_ar');
  if (error) throw new Error(error.message);
  return data as Neighborhood[];
});
export const getTimers = () => cached('timers', async () => {
  const { data } = await supabase.from('app_settings').select('value').eq('key', 'order_timers').maybeSingle();
  return ((data?.value as Timers) ?? { reminder_seconds: 30, escalation_seconds: 60, supervisor_seconds: 180, lock_minutes: 10 });
});
export const getSetting = <T,>(key: string) => cached(`setting:${key}`, async () => {
  const { data } = await supabase.from('app_settings').select('value').eq('key', key).maybeSingle();
  return (data?.value ?? null) as T | null;
});

export function useLoad<T>(fn: () => Promise<T>) {
  const [v, setV] = useState<T | null>(null);
  useEffect(() => {
    // retry on failure (weak signal, phone waking up) instead of spinning forever
    let alive = true; let tries = 0; let timer: ReturnType<typeof setTimeout> | undefined;
    const go = () => fn().then((x) => { if (alive) setV(x); }).catch(() => {
      if (!alive) return;
      tries += 1; timer = setTimeout(go, Math.min(15000, 1500 * 2 ** (tries - 1)));
    });
    const online = () => { clearTimeout(timer); go(); };
    go();
    window.addEventListener('online', online);
    return () => { alive = false; clearTimeout(timer); window.removeEventListener('online', online); };
  }, [fn]);
  return v;
}
export const useCategories = () => useLoad(getCategories);
export const useCities = () => useLoad(getCities);
export const useNeighborhoods = () => useLoad(getNeighborhoods);
export const useTimers = () => useLoad(getTimers);

/** Customer location (profile when signed in, localStorage otherwise). */
export interface Loc { city_id: number | null; neighborhood_id: number | null; lat: number | null; lng: number | null; address?: string | null }
const LKEY = 'souq.location.v1';
export function readLocalLoc(): Loc {
  try { return JSON.parse(localStorage.getItem(LKEY) || 'null') ?? { city_id: null, neighborhood_id: null, lat: null, lng: null }; }
  catch { return { city_id: null, neighborhood_id: null, lat: null, lng: null }; }
}
export function saveLocalLoc(l: Loc) { try { localStorage.setItem(LKEY, JSON.stringify(l)); } catch { /* ignore */ } }
