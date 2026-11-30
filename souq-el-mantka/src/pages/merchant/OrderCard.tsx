import { useState } from 'react';
import { Check, MapPin, Phone, X, MessageCircle } from 'lucide-react';
import { rpc } from '../../lib/supabase';
import { useLang } from '../../lib/i18n';
import { useTimers } from '../../lib/data';
import { localPhone, money, statusLabel, telHref, timeOnly, waHref } from '../../lib/format';
import { stopAlarm } from '../../lib/sound';
import type { Order, OrderStatus } from '../../lib/types';
import { Elapsed, Modal, ResponseCountdown, StatusBadge, useAction } from '../../components/ui';
import { gmapsLink } from '../../components/MapPicker';

export function nextStatuses(o: Order): OrderStatus[] {
  switch (o.status) {
    case 'ACCEPTED': return ['PREPARING'];
    case 'PREPARING': return ['READY'];
    case 'READY': return o.fulfillment === 'delivery' ? ['OUT_FOR_DELIVERY', 'COMPLETED'] : ['COMPLETED'];
    case 'OUT_FOR_DELIVERY': return ['COMPLETED'];
    default: return [];
  }
}

export function OrderCard({ o, onChange }: { o: Order; onChange: () => void }) {
  const { tr, lang } = useLang();
  const timers = useTimers();
  const { busy, run } = useAction();
  const [rejectOpen, setRejectOpen] = useState(false);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [reason, setReason] = useState('');
  const waiting = o.status === 'PENDING' || o.status === 'ESCALATED';

  const respond = (accept: boolean) => run(accept ? 'acc' : 'rej', async () => {
    await rpc('merchant_respond_order', { p_order: o.id, p_accept: accept, p_reason: accept ? null : reason });
    stopAlarm(); setRejectOpen(false); onChange();
  }, accept ? tr('تم قبول الطلب', 'Order accepted') : tr('تم رفض الطلب', 'Order rejected'));

  const move = (s: OrderStatus, note?: string) => run(s, async () => {
    await rpc('merchant_update_order_status', { p_order: o.id, p_status: s, p_note: note ?? null });
    setCancelOpen(false); onChange();
  }, statusLabel(s, tr));

  return (
    <div className={`order-card st-${o.status} ${waiting ? 'flash' : ''}`}>
      <div className="row-between">
        <div className="row"><b style={{ fontSize: '1.1rem' }}>#{o.order_number}</b><StatusBadge status={o.status} />
          <span className="badge badge-muted">{o.fulfillment === 'delivery' ? tr('توصيل', 'Delivery') : tr('استلام', 'Pickup')}</span></div>
        <small className="muted">{timeOnly(o.created_at, lang)} • <Elapsed since={o.created_at} warnAt={30} dangerAt={60} /></small>
      </div>
      {waiting && timers && <ResponseCountdown createdAt={o.created_at} limit={timers.escalation_seconds} />}
      <div className="order-items">
        {o.order_items?.map((i) => <div key={i.id}><span><b>{i.quantity} ×</b> {i.product_name}</span><span>{money(i.line_total, lang)}</span></div>)}
        {Number(o.discount) > 0 && <div><span>{tr('خصم', 'Discount')}</span><span>− {money(o.discount, lang)}</span></div>}
        {o.fulfillment === 'delivery' && <div><span>{tr('توصيل', 'Delivery')}</span><span>{money(o.delivery_fee, lang)}</span></div>}
        <div style={{ borderTop: '1px dashed var(--line)', marginTop: '.3rem', paddingTop: '.3rem' }}><b>{tr('الإجمالي (كاش)', 'Total (cash)')}</b><b>{money(o.total, lang)}</b></div>
      </div>
      <div className="row" style={{ fontSize: '.9rem', gap: '.4rem 1rem' }}>
        <span><b>{o.customer_name}</b> — <a href={telHref(o.customer_phone)} className="ltr">{localPhone(o.customer_phone)}</a></span>
        {o.delivery_address && <span><MapPin size={14} /> {o.delivery_address}</span>}
        {o.delivery_lat && o.delivery_lng && <a href={gmapsLink(o.delivery_lat, o.delivery_lng)} target="_blank" rel="noopener">{tr('الموقع على الخريطة', 'Map location')}</a>}
      </div>
      {o.notes && <div className="alert alert-info" style={{ margin: '.5rem 0 0' }}>📝 {o.notes}</div>}

      <div className="row" style={{ marginTop: '.8rem' }}>
        {waiting ? (<>
          <button className="btn btn-lg" style={{ flex: 2 }} disabled={!!busy} onClick={() => respond(true)}><Check /> {tr('قبول الطلب', 'Accept')}</button>
          <button className="btn btn-lg btn-ghost" style={{ flex: 1, color: 'var(--red)' }} disabled={!!busy} onClick={() => setRejectOpen(true)}><X /> {tr('رفض', 'Reject')}</button>
        </>) : (<>
          {nextStatuses(o).map((s) => <button key={s} className="btn" disabled={!!busy} onClick={() => move(s)}>{tr('تحويل إلى:', 'Mark as:')} {statusLabel(s, tr)}</button>)}
          <a className="btn btn-soft" href={telHref(o.customer_phone)}><Phone size={16} /> {tr('اتصل بالعميل', 'Call customer')}</a>
          <a className="btn btn-soft" href={waHref(o.customer_phone)} target="_blank" rel="noopener"><MessageCircle size={16} /></a>
          {(o.status === 'ACCEPTED' || o.status === 'PREPARING') && <button className="btn btn-ghost btn-sm" onClick={() => setCancelOpen(true)}>{tr('إلغاء', 'Cancel')}</button>}
        </>)}
      </div>

      <Modal open={rejectOpen} onClose={() => setRejectOpen(false)} title={tr('رفض الطلب', 'Reject order')}
        footer={<button className="btn btn-danger" disabled={!reason.trim() || !!busy} onClick={() => respond(false)}>{tr('تأكيد الرفض', 'Confirm reject')}</button>}>
        <div className="row" style={{ marginBottom: '.6rem' }}>
          {[tr('منتج غير متوفر', 'Item out of stock'), tr('المحل زحمة جداً', 'Too busy'), tr('العنوان بعيد', 'Address too far'), tr('المحل هيقفل', 'Closing soon')].map((r) =>
            <button key={r} className="btn btn-soft btn-sm" onClick={() => setReason(r)}>{r}</button>)}
        </div>
        <label className="field"><span>{tr('سبب الرفض (بيوصل للعميل)', 'Reason (sent to customer)')}</span><input className="input" value={reason} onChange={(e) => setReason(e.target.value)} /></label>
      </Modal>
      <Modal open={cancelOpen} onClose={() => setCancelOpen(false)} title={tr('إلغاء طلب مقبول', 'Cancel accepted order')}
        footer={<button className="btn btn-danger" disabled={!reason.trim() || !!busy} onClick={() => move('CANCELLED', reason)}>{tr('تأكيد الإلغاء', 'Confirm')}</button>}>
        <p className="muted">{tr('إلغاء الطلب بعد قبوله بيأثر على تقييم أداء المحل.', 'Cancelling after accepting affects your performance score.')}</p>
        <label className="field"><span>{tr('السبب', 'Reason')}</span><input className="input" value={reason} onChange={(e) => setReason(e.target.value)} /></label>
      </Modal>
    </div>
  );
}
