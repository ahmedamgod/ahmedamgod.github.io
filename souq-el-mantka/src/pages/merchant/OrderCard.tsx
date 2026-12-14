import { useEffect, useState } from 'react';
import { Bike, Check, MapPin, Phone, X, MessageCircle } from 'lucide-react';
import { rpc } from '../../lib/supabase';
import { useLang } from '../../lib/i18n';
import { useTimers } from '../../lib/data';
import { localPhone, money, statusLabel, telHref, timeOnly, waHref } from '../../lib/format';
import { stopAlarm } from '../../lib/sound';
import type { Order, OrderStatus } from '../../lib/types';
import { Elapsed, Modal, ResponseCountdown, StatusBadge, useAction } from '../../components/ui';
import { gmapsLink } from '../../lib/geo';

export const isPlatform = (o: Pick<Order, 'delivery_mode' | 'fulfillment'>) => o.delivery_mode === 'platform' && o.fulfillment === 'delivery';

export function nextStatuses(o: Order): OrderStatus[] {
  if (isPlatform(o)) return o.status === 'ACCEPTED' ? ['PREPARING'] : o.status === 'PREPARING' ? ['READY'] : [];
  switch (o.status) {
    case 'ACCEPTED': return ['PREPARING'];
    case 'PREPARING': return ['READY'];
    // the customer confirms receipt; the shop only says it handed the order over (canHandOver)
    case 'READY': return o.fulfillment === 'delivery' ? ['OUT_FOR_DELIVERY'] : [];
    default: return [];
  }
}

/** shop delivering itself (or a pickup order): "I handed it to the customer" -> customer confirms */
export const canHandOver = (o: Order) => !isPlatform(o) && !o.handed_over_at
  && ((o.fulfillment === 'delivery' && o.status === 'OUT_FOR_DELIVERY') || (o.fulfillment === 'pickup' && o.status === 'READY'));

export function OrderCard({ o, onChange, defaultPrep }: { o: Order; onChange: () => void; defaultPrep?: number | null }) {
  const { tr, lang } = useLang();
  const timers = useTimers();
  const { busy, run } = useAction();
  const [rejectOpen, setRejectOpen] = useState(false);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [reason, setReason] = useState('');
  const [prep, setPrep] = useState<number | null>(defaultPrep ?? null);
  const waiting = o.status === 'PENDING' || o.status === 'ESCALATED';
  const platform = isPlatform(o);
  const [courier, setCourier] = useState<{ name: string; phone: string } | null>(null);
  useEffect(() => { if (platform && o.courier_id) rpc<{ name: string; phone: string } | null>('get_order_courier', { p_order: o.id }).then(setCourier, () => {}); else setCourier(null); }, [platform, o.courier_id, o.id]);

  const respond = (accept: boolean) => run(accept ? 'acc' : 'rej', async () => {
    await rpc('merchant_respond_order', { p_order: o.id, p_accept: accept, p_reason: accept ? null : reason, p_prep_minutes: accept ? prep : null });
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
        {o.order_items?.map((i) => <div key={i.id}><span><b>{i.quantity} ×</b> {i.product_name}{i.options_text && <small className="opt-text">↳ {i.options_text}</small>}</span><span>{money(i.line_total, lang)}</span></div>)}
        {Number(o.discount) > 0 && <div><span>{tr('خصم', 'Discount')}</span><span>− {money(o.discount, lang)}</span></div>}
        {o.fulfillment === 'delivery' && <div><span>{tr('توصيل', 'Delivery')}{o.delivery_km != null && ` (${o.delivery_km} ${tr('كم', 'km')})`}</span><span>{money(o.delivery_fee, lang)}</span></div>}
        {platform
          ? <div style={{ borderTop: '1px dashed var(--line)', marginTop: '.3rem', paddingTop: '.3rem' }}><b>{tr('الطيار هيدفعلك كاش', 'Courier pays you (cash)')}</b><b>{money(Number(o.subtotal) - Number(o.discount), lang)}</b></div>
          : <div style={{ borderTop: '1px dashed var(--line)', marginTop: '.3rem', paddingTop: '.3rem' }}><b>{tr('الإجمالي (كاش)', 'Total (cash)')}</b><b>{money(o.total, lang)}</b></div>}
      </div>
      {platform && (
        <div className="deliv-platform">
          <Bike size={18} /> <b>{tr('دليفري سوق المنطقة', 'Souq El Mantka delivery')}</b>
          {courier ? <span> — {courier.name} <a href={telHref(courier.phone)} className="ltr">{localPhone(courier.phone)}</a>{o.picked_up_at && ' ✓ ' + tr('استلم', 'picked up')}</span>
            : <small className="muted"> — {tr('جهّز الطلب والطيار هييجي يستلمه ويدفعلك', 'Prepare it; a courier will pick up and pay you')}</small>}
        </div>
      )}
      {platform ? (o.delivery_address && <div className="row" style={{ fontSize: '.9rem' }}><span><b>{o.customer_name}</b></span><span><MapPin size={14} /> {o.delivery_address}</span></div>) :
      <div className="row" style={{ fontSize: '.9rem', gap: '.4rem 1rem' }}>
        <span><b>{o.customer_name}</b> — <a href={telHref(o.customer_phone)} className="ltr">{localPhone(o.customer_phone)}</a></span>
        {o.delivery_address && <span><MapPin size={14} /> {o.delivery_address}</span>}
        {o.delivery_lat && o.delivery_lng && <a href={gmapsLink(o.delivery_lat, o.delivery_lng)} target="_blank" rel="noopener">{tr('الموقع على الخريطة', 'Map location')}</a>}
      </div>}
      {o.notes && <div className="alert alert-info" style={{ margin: '.5rem 0 0' }}>📝 {o.notes}</div>}

      {waiting && (
        <div className="prep-chips" role="group" aria-label={tr('وقت التجهيز', 'Prep time')}>
          <span>⏱️ {tr('هيجهز خلال:', 'Ready in:')}</span>
          {[10, 15, 20, 30, 45, 60].map((m) => <button key={m} className={prep === m ? 'on' : ''} onClick={() => setPrep(prep === m ? null : m)}>{m} {tr('د', 'm')}</button>)}
        </div>
      )}
      {o.estimated_ready_at && !waiting && !['COMPLETED', 'OUT_FOR_DELIVERY'].includes(o.status) && <small className="muted">⏱️ {tr('متوقع يجهز', 'Ready by')} {timeOnly(o.estimated_ready_at, lang)}</small>}
      {o.receipt_disputed_at && o.status !== 'COMPLETED' && <div className="alert alert-danger" style={{ marginTop: '.6rem', marginBottom: 0 }}>⚠️ {tr('العميل بيقول إنه ما استلمش الطلب', 'The customer says they did not receive it')}{o.receipt_dispute_note ? `: ${o.receipt_dispute_note}` : ''} — {tr('فريق المتابعة هيتواصل معاك', 'support will contact you')}</div>}
      <div className="row" style={{ marginTop: '.8rem' }}>
        {waiting ? (<>
          <button className="btn btn-lg" style={{ flex: 2 }} disabled={!!busy} onClick={() => respond(true)}><Check /> {tr('قبول الطلب', 'Accept')}</button>
          <button className="btn btn-lg btn-ghost" style={{ flex: 1, color: 'var(--red)' }} disabled={!!busy} onClick={() => setRejectOpen(true)}><X /> {tr('رفض', 'Reject')}</button>
        </>) : (<>
          {nextStatuses(o).map((s) => <button key={s} className="btn" disabled={!!busy} onClick={() => move(s)}>{tr('تحويل إلى:', 'Mark as:')} {statusLabel(s, tr)}</button>)}
          {canHandOver(o) && <button className="btn" disabled={!!busy} onClick={() => move('COMPLETED')}>🤝 {tr('سلّمت الطلب للعميل', 'Handed to the customer')}</button>}
          {o.handed_over_at && o.status !== 'COMPLETED' && !o.receipt_disputed_at && <small className="muted">⏳ {tr('مستني العميل يأكد إنه استلم', 'Waiting for the customer to confirm receipt')}</small>}
          {!platform && <a className="btn btn-soft" href={telHref(o.customer_phone)}><Phone size={16} /> {tr('اتصل بالعميل', 'Call customer')}</a>}
          {!platform && <a className="btn btn-soft" href={waHref(o.customer_phone)} target="_blank" rel="noopener"><MessageCircle size={16} /></a>}
          {platform && o.status === 'READY' && <small className="muted">{tr('مستني الطيار يستلم', 'Waiting for courier pickup')}</small>}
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
