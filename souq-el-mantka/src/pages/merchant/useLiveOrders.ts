import { useCallback, useEffect, useRef, useState } from 'react';
import { supabase } from '../../lib/supabase';
import { startAlarm, stopAlarm } from '../../lib/sound';
import { useRefreshable } from '../../lib/data';
import type { Order } from '../../lib/types';

const ACTIVE = ['PENDING', 'ESCALATED', 'ACCEPTED', 'PREPARING', 'READY', 'OUT_FOR_DELIVERY'];

/**
 * Live feed of the shop's active orders: realtime subscription + 10 s polling
 * fallback. Rings a repeating alarm while any order waits for a response.
 */
export function useLiveOrders(shopId: string | null) {
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const known = useRef<Set<string>>(new Set());
  const first = useRef(true);

  const load = useCallback(async () => {
    if (!shopId) return;
    const { data } = await supabase.from('orders').select('*, order_items(*)').eq('shop_id', shopId)
      .in('status', ACTIVE).order('created_at', { ascending: true });
    const list = (data as Order[]) ?? [];
    const waiting = list.filter((o) => o.status === 'PENDING' || o.status === 'ESCALATED');
    const fresh = waiting.some((o) => !known.current.has(o.id));
    list.forEach((o) => known.current.add(o.id));
    if (waiting.length && (fresh || first.current)) startAlarm();
    if (!waiting.length) stopAlarm();
    first.current = false;
    setOrders(list); setLoading(false);
  }, [shopId]);

  useRefreshable(load);
  useEffect(() => {
    if (!shopId) return;
    load();
    const ch = supabase.channel(`shop-orders-${shopId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'orders', filter: `shop_id=eq.${shopId}` }, () => load())
      .subscribe();
    const t = setInterval(load, 10000);
    return () => { supabase.removeChannel(ch); clearInterval(t); stopAlarm(); };
  }, [shopId, load]);

  return {
    orders, loading, reload: load,
    waiting: orders.filter((o) => o.status === 'PENDING' || o.status === 'ESCALATED'),
    inProgress: orders.filter((o) => !['PENDING', 'ESCALATED'].includes(o.status)),
  };
}
