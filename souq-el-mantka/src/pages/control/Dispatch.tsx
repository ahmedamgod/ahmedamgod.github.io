import { useEffect, useState } from 'react';
import { Bike, Phone, Store, CheckCircle2, Wallet } from 'lucide-react';
import { supabase, must, rpc } from '../../lib/supabase';
import { useLang } from '../../lib/i18n';
import { useQuery } from '../../lib/data';
import { dateTime, localPhone, money, telHref, timeOnly } from '../../lib/format';
import type { Order, OrderStatus } from '../../lib/types';
import { Badge, Elapsed, Empty, Modal, Spinner, StatusBadge, useAction } from '../../components/ui';

interface Row { order_id: string; order_number: number; status: OrderStatus; created_at: string; accepted_at: string | null; estimated_ready_at: string | null;
  total: number; food_cost: number; shop_name: string; shop_address: string; shop_phone: string; customer_name: string; delivery_address: string;
  courier_id: string | null; courier_name: string | null; courier_assigned_at: string | null; picked_up_at: string | null; payment_status: string }
export interface CourierRow { user_id: string; full_name: string; phone: string; vehicle: string; is_active: boolean; is_available: boolean;
  cash_limit: number; active_orders: number; delivered_today: number; ledger: { balance: number; today_earnings: number; total_delivered: number } }

/** Platform-delivery orders: assign a courier, follow pickup and delivery. */
export function DispatchBoard() {
  const { tr, lang } = useLang();
  const { busy, run } = useAction();
  const [pick, setPick] = useState<Row | null>(null);
  const board = useQuery(() => rpc<Row[]>('dispatch_board'), []);
  const couriers = useQuery(() => rpc<CourierRow[]>('admin_couriers_overview'), []);
  useEffect(() => {
    const ch = supabase.channel('dispatch').on('postgres_changes', { event: '*', schema: 'public', table: 'orders' }, () => board.reload(true)).subscribe();
    const t = setInterval(() => { board.reload(true); couriers.reload(true); }, 10000);
    return () => { supabase.removeChannel(ch); clearInterval(t); };
  }, []); // eslint-disable-line
  const rows = board.data ?? [];
  const waiting = rows.filter((r) => !r.courier_id && ['ACCEPTED', 'PREPARING', 'READY'].includes(r.status));
  const notYet = rows.filter((r) => !r.courier_id && ['PENDING', 'ESCALATED'].includes(r.status));
  const moving = rows.filter((r) => r.courier_id);
  const online = (couriers.data ?? []).filter((c) => c.is_active);

  const Card = ({ r }: { r: Row }) => (
    <div className={`cc-item ${!r.courier_id && r.status !== 'PENDING' && r.status !== 'ESCALATED' ? 'esc' : ''}`} style={{ cursor: 'default' }}>
      <div className="row-between"><b>#{r.order_number} • {r.shop_name}</b><StatusBadge status={r.status} /></div>
      <small className="muted">🏪 {r.shop_address} • <a href={telHref(r.shop_phone)} className="ltr">{localPhone(r.shop_phone)}</a></small><br />
      <small className="muted">📍 {r.customer_name} — {r.delivery_address}</small>
      <div className="row-between" style={{ marginTop: '.35rem' }}>
        <small>{tr('ادفع للمحل', 'Pay shop')} <b>{money(r.food_cost, lang)}</b> • {r.payment_status === 'prepaid' ? <Badge tone="ok">{tr('مدفوع', 'Prepaid')}</Badge> : <>{tr('حصّل', 'Collect')} <b>{money(r.total, lang)}</b></>}</small>
        {r.estimated_ready_at && !r.picked_up_at && <small>⏱️ {timeOnly(r.estimated_ready_at, lang)}</small>}
      </div>
      {r.courier_id ? (
        <div className="row-between" style={{ marginTop: '.4rem' }}>
          <span><Bike size={14} /> <b>{r.courier_name}</b> {r.picked_up_at ? <Badge tone="info">{tr('في الطريق للعميل', 'On the way')}</Badge> : <Badge tone="warn">{tr('رايح للمحل', 'Going to shop')}</Badge>}</span>
          {!r.picked_up_at && <button className="btn btn-ghost btn-sm" onClick={() => setPick(r)}>{tr('تغيير الطيار', 'Reassign')}</button>}
        </div>
      ) : !['PENDING', 'ESCALATED'].includes(r.status) && (
        <button className="btn btn-orange btn-block" style={{ marginTop: '.5rem' }} onClick={() => setPick(r)}><Bike size={17} /> {tr('كلّف طيار', 'Assign courier')} <Elapsed since={r.accepted_at ?? r.created_at} warnAt={300} dangerAt={600} /></button>
      )}
    </div>
  );

  return (
    <div>
      <div className="stats">
        <div className="stat stat-danger"><div className="stat-icon"><Bike /></div><div><div className="stat-value">{waiting.length}</div><div className="stat-label">{tr('مستني طيار', 'Need a courier')}</div></div></div>
        <div className="stat stat-info"><div className="stat-icon"><Bike /></div><div><div className="stat-value">{moving.length}</div><div className="stat-label">{tr('مع طيار', 'With a courier')}</div></div></div>
        <div className="stat"><div className="stat-icon"><CheckCircle2 /></div><div><div className="stat-value">{online.filter((c) => c.is_available).length} / {online.length}</div><div className="stat-label">{tr('طيارين متاحين', 'Couriers available')}</div></div></div>
      </div>
      {board.loading ? <Spinner /> : rows.length === 0 ? <Empty icon={<Bike size={32} />} title={tr('مفيش أوردرات توصيل دلوقتي', 'No platform deliveries right now')} hint={tr('هنا بتظهر طلبات المحلات اللي شغالة بـ "دليفري سوق المنطقة"', 'Orders of shops using platform delivery appear here')} /> : (
        <div className="list">
          {waiting.map((r) => <Card key={r.order_id} r={r} />)}
          {moving.map((r) => <Card key={r.order_id} r={r} />)}
          {notYet.length > 0 && <small className="muted">{tr(`${notYet.length} طلب لسه المحل مقبلهوش`, `${notYet.length} not yet accepted by the shop`)}</small>}
          {notYet.map((r) => <Card key={r.order_id} r={r} />)}
        </div>
      )}
      <Modal open={!!pick} onClose={() => setPick(null)} title={`${tr('كلّف طيار بالأوردر', 'Assign courier')} #${pick?.order_number ?? ''}`}>
        {!online.length ? <Empty title={tr('مفيش طيارين', 'No couriers')} hint={tr('ضيف طيارين من لوحة الإدارة ← الطيارين', 'Add couriers in Admin → Couriers')} /> : (
          <div className="app-tiles">{[...online].sort((a, b) => Number(b.is_available) - Number(a.is_available) || a.active_orders - b.active_orders).map((c) => (
            <button key={c.user_id} className="app-tile" disabled={!!busy} onClick={() => run('as', async () => { await rpc('assign_courier', { p_order: pick!.order_id, p_courier: c.user_id }); setPick(null); board.reload(true); couriers.reload(true); }, tr(`اتبعت لـ ${c.full_name}`, `Assigned to ${c.full_name}`))}>
              <span className="app-tile-ic" style={{ background: c.is_available ? 'var(--green)' : '#94a3b8' }}><Bike size={22} /></span>
              <span style={{ flex: 1, textAlign: 'start' }}><b>{c.full_name}</b>
                <small className="muted" style={{ display: 'block' }}>{c.is_available ? tr('متاح', 'Available') : tr('مش متاح', 'Offline')} • {tr(`معاه ${c.active_orders} أوردر`, `${c.active_orders} active`)} • {tr(`النهارده ${c.delivered_today}`, `${c.delivered_today} today`)}</small></span>
              <a href={telHref(c.phone)} onClick={(e) => e.stopPropagation()} className="icon-btn"><Phone size={17} /></a>
            </button>))}</div>
        )}
      </Modal>
    </div>
  );
}

/** Orders of customers who must prepay: confirm the transfer, then the order goes to the shop. */
export function PrepayQueue() {
  const { tr, lang } = useLang();
  const { busy, run } = useAction();
  const [ref, setRef] = useState<Record<string, string>>({});
  const q = useQuery(async () => must(await supabase.from('orders').select('*, shops(name)').eq('status', 'AWAITING_PAYMENT').order('created_at')) as (Order & { shops: { name: string } })[], []);
  useEffect(() => { const t = setInterval(() => q.reload(true), 15000); return () => clearInterval(t); }, []); // eslint-disable-line
  return q.loading ? <Spinner /> : !q.data?.length ? <Empty icon={<Wallet size={32} />} title={tr('مفيش طلبات مستنية دفع مسبق', 'No orders awaiting prepayment')} hint={tr('العملاء اللي رفضوا الاستلام مرتين طلباتهم بتستنى هنا لحد ما تأكد التحويل', 'Orders of customers who refused twice wait here until you confirm the transfer')} /> : (
    <div className="list">{q.data.map((o) => (
      <div key={o.id} className="card" style={{ marginTop: 0 }}>
        <div className="row-between"><b>#{o.order_number} • {o.shops?.name}</b><b>{money(o.total, lang)}</b></div>
        <small className="muted">{o.customer_name} • <a href={telHref(o.customer_phone)} className="ltr">{localPhone(o.customer_phone)}</a> • {dateTime(o.created_at, lang)}</small>
        <div className="alert alert-info" style={{ margin: '.5rem 0' }}>{o.prepay_reference ? <>{tr('العميل بعت رقم تحويل', 'Customer reference')}: <b className="ltr">{o.prepay_reference}</b></> : tr('العميل لسه مابعتش رقم التحويل', 'No reference sent yet')}</div>
        <p className="muted" style={{ fontSize: '.85rem' }}>{tr('اتأكد إن المبلغ وصل فعلاً في InstaPay أو المحفظة قبل التأكيد.', 'Check the money actually arrived before confirming.')}</p>
        <div className="row" style={{ flexWrap: 'nowrap' }}>
          <input className="input" placeholder={tr('رقم العملية (اختياري)', 'Reference (optional)')} value={ref[o.id] ?? ''} onChange={(e) => setRef({ ...ref, [o.id]: e.target.value })} />
          <button className="btn" disabled={!!busy} onClick={() => run(o.id, async () => { await rpc('confirm_prepayment', { p_order: o.id, p_reference: ref[o.id] || null }); q.reload(true); }, tr('تم تأكيد الدفع والطلب اتبعت للمحل', 'Confirmed; sent to the shop'))}>{tr('✅ الفلوس وصلت', '✅ Paid')}</button>
        </div>
        <button className="btn btn-ghost btn-sm" style={{ color: 'var(--red)', marginTop: '.4rem' }} disabled={!!busy}
          onClick={() => { const r = prompt(tr('سبب الإلغاء', 'Cancel reason')); if (r) run('c' + o.id, async () => { await rpc('admin_cancel_order', { p_order: o.id, p_reason: r }); q.reload(true); }); }}><Store size={14} /> {tr('إلغاء الطلب', 'Cancel order')}</button>
      </div>))}</div>
  );
}
