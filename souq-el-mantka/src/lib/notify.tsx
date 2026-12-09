import { createContext, useCallback, useContext, useEffect, useRef, useState, ReactNode } from 'react';
import { supabase } from './supabase';
import { useAuth } from './auth';
import { useRefreshable } from './data';
import { useLang } from './i18n';
import { browserNotify, chime, startAlarm } from './sound';
import { useToast } from '../components/ui';
import { pushActiveHere, refreshPush } from './push';
import { guardAlarmOwner, isApp } from './native';
import type { Notification } from './types';

interface Ctx {
  items: Notification[];
  unread: number;
  markAllRead: () => Promise<void>;
  markRead: (id: number) => Promise<void>;
  reload: () => Promise<void>;
  /** increments on every realtime notification — pages use it to refetch */
  pulse: number;
}
const NCtx = createContext<Ctx>({ items: [], unread: 0, markAllRead: async () => {}, markRead: async () => {}, reload: async () => {}, pulse: 0 });

// Types that must make an audible, repeating alarm (merchant side).
const ALARM_TYPES = new Set(['new_order', 'order_reminder', 'confirm_in_app', 'order_escalated_merchant', 'courier_assigned']);

export function NotificationsProvider({ children }: { children: ReactNode }) {
  const { session, ready } = useAuth();
  const { lang } = useLang();
  const toast = useToast();
  const [items, setItems] = useState<Notification[]>([]);
  const [pulse, setPulse] = useState(0);
  const uid = session?.user.id;
  const langRef = useRef(lang); langRef.current = lang;
  const topRef = useRef<number | undefined>(undefined);
  topRef.current = items[0]?.id;

  const reload = useCallback(async () => {
    if (!uid) { setItems([]); return; }
    const { data } = await supabase.from('notifications').select('*').eq('user_id', uid)
      .order('created_at', { ascending: false }).limit(60);
    setItems((data as Notification[]) ?? []);
  }, [uid]);

  useRefreshable(reload);
  // keep this phone's push subscription linked to whoever is signed in
  useEffect(() => { if (ready && isApp()) guardAlarmOwner(uid ?? null); }, [ready, uid]);
  useEffect(() => {
    if (!uid) return;
    if (isApp()) return;   // the Android app uses its own alarm, not web push
    refreshPush();
    const onMsg = (e: MessageEvent) => { if (e.data?.type === 'souq-push-resubscribe') refreshPush(); };
    navigator.serviceWorker?.addEventListener('message', onMsg);
    return () => navigator.serviceWorker?.removeEventListener('message', onMsg);
  }, [uid]);
  useEffect(() => {
    reload();
    if (!uid) return;
    const ch = supabase.channel(`notif-${uid}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'notifications', filter: `user_id=eq.${uid}` }, (p) => {
        const n = p.new as Notification;
        setItems((l) => [n, ...l.filter((x) => x.id !== n.id)].slice(0, 60));
        setPulse((x) => x + 1);
        const title = langRef.current === 'en' && typeof n.data?.title_en === 'string' ? (n.data.title_en as string) : n.title;
        toast(title, n.priority === 'critical' ? 'danger' : 'info');
        if (ALARM_TYPES.has(n.type)) startAlarm(); else if (n.priority !== 'normal') chime();
        if (!pushActiveHere() && !isApp()) browserNotify(title, n.body);   // the phone notification already shows it
      })
      .subscribe();
    // safety net if the realtime socket drops: poll every 20 s
    const poll = setInterval(async () => {
      const { data } = await supabase.from('notifications').select('id').eq('user_id', uid).order('id', { ascending: false }).limit(1);
      const top = (data as { id: number }[] | null)?.[0]?.id;
      if (top && topRef.current !== top) { await reload(); setPulse((x) => x + 1); }
    }, 20000);
    return () => { supabase.removeChannel(ch); clearInterval(poll); };
  }, [uid, reload, toast]);

  const value: Ctx = {
    items, pulse, reload,
    unread: items.filter((i) => !i.is_read).length,
    async markAllRead() { await supabase.rpc('mark_notifications_read', { p_ids: null }); setItems((l) => l.map((i) => ({ ...i, is_read: true }))); },
    async markRead(id) { await supabase.rpc('mark_notifications_read', { p_ids: [id] }); setItems((l) => l.map((i) => (i.id === id ? { ...i, is_read: true } : i))); },
  };
  return <NCtx.Provider value={value}>{children}</NCtx.Provider>;
}
export const useNotifications = () => useContext(NCtx);
