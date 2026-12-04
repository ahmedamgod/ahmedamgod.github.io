import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Bike, Check, MessageCircle, Phone, X, Clock, AlertTriangle, Wallet } from 'lucide-react';
import { supabase, must, rpc } from '../../lib/supabase';
import { useLang } from '../../lib/i18n';
import { useCart } from '../../lib/cart';
import { getSetting, useQuery } from '../../lib/data';
import { dateTime, errorMessage, localPhone, money, statusLabel, telHref, timeOnly, waHref, STATUS_FLOW } from '../../lib/format';
import type { Order, OrderStatus } from '../../lib/types';
import { Empty, Modal, Spinner, StarInput, StatusBadge, useToast } from '../../components/ui';

interface DeliverySetting { prepay_instapay?: string; prepay_wallet?: string }

function PrepayPanel({ o, onDone }: { o: Order; onDone: () => void }) {
  const { tr, lang } = useLang();
  const toast = useToast();
  const [s, setS] = useState<DeliverySetting | null>(null);
  const [ref, setRef] = useState(o.prepay_reference ?? '');
  const [busy, setBusy] = useState(false);
  useEffect(() => { getSetting<DeliverySetting>('delivery').then(setS); }, []);
  const send = async () => {
    setBusy(true);
    try { await rpc('customer_prepay_reference', { p_order: o.id, p_reference: ref }); toast(tr('تمام، هنراجع التحويل ونبعت طلبك للمحل', 'Thanks — we will verify and send your order')); onDone(); }
    catch (e) { toast(errorMessage(e, tr), 'danger'); } finally { setBusy(false); }
  };
  return (
    <div className="card" style={{ borderColor: 'var(--orange)' }}>
      <h3 style={{ marginTop: 0 }}><Wallet size={18} /> {tr('ادفع الأول عشان طلبك يتبعت', 'Pay first to send your order')}</h3>
      <p className="muted">{tr('علشان اترفض استلام أوردرات قبل كده، طلباتك محتاجة دفع مقدم. حوّل المبلغ واكتب رقم العملية، وأول ما فريقنا يتأكد الطلب هيروح للمحل على طول.', 'Because earlier orders were refused, your orders need prepayment. Transfer the amount and enter the reference; once verified the order goes to the shop.')}</p>
      <div className="kv"><span>{tr('المبلغ', 'Amount')}</span><b>{money(o.total, lang)}</b></div>
      {s?.prepay_instapay && <div className="kv"><span>InstaPay</span><b className="ltr" style={{ userSelect: 'all' }}>{s.prepay_instapay}</b></div>}
      {s?.prepay_wallet && <div className="kv"><span>{tr('محفظة', 'Wallet')}</span><b className="ltr" style={{ userSelect: 'all' }}>{s.prepay_wallet}</b></div>}
      {s && !s.prepay_instapay && !s.prepay_wallet && <div className="alert alert-warn">{tr('كلم خدمة العملاء علشان يقولولك تحوّل فين.', 'Contact support for payment details.')}</div>}
      <div className="kv"><span>{tr('اكتب في ملاحظة التحويل', 'Transfer note')}</span><b>#{o.order_number}</b></div>
      <label className="field" style={{ marginTop: '.6rem' }}><span>{tr('رقم العملية أو آخر 4 أرقام من الرقم اللي حولت منه', 'Transaction reference')}</span>
        <input className="input" dir="ltr" value={ref} onChange={(e) => setRef(e.target.value)} /></label>
      <button className="btn btn-block" disabled={busy || ref.trim().length < 3} onClick={send}>{o.prepay_reference ? tr('تحديث رقم العملية', 'Update reference') : tr('حوّلت — ابعت', 'I paid — send')}</button>
      {o.prepay_reference && <small className="muted">✓ {tr('وصلنا رقم العملية، بنراجعه دلوقتي', 'Reference received, being verified')}</small>}
    </div>
  );
}

function CourierCard({ o }: { o: Order }) {
  const { tr } = useLang();
  const [c, setC] = useState<{ name: string; phone: string } | null>(null);
  useEffect(() => { if (o.courier_id) rpc<{ name: string; phone: string } | null>('get_order_courier', { p_order: o.id }).then(setC, () => {}); }, [o.id, o.courier_id]);
  if (!o.courier_id || !c || !['ACCEPTED', 'PREPARING', 'READY', 'OUT_FOR_DELIVERY'].includes(o.status)) return null;
  return (
    <div className="deliv-platform" style={{ justifyContent: 'space-between' }}>
      <span><Bike size={18} /> <b>{c.name}</b> {o.picked_up_at ? tr('استلم طلبك وجايلك 🛵', 'picked up your order and is on the way 🛵') : tr('رايح يستلم طلبك من المحل', 'is heading to the shop')}</span>
      <a className="btn btn-soft btn-sm" href={telHref(c.phone)}><Phone size={15} /> <span className="ltr">{localPhone(c.phone)}</span></a>
    </div>
  );
}

interface Hist { id: number; from_status: OrderStatus | null; to_status: OrderStatus; actor_role: string; note: string | null; created_at: string }

export default function OrderDetail() {
  const { id } = useParams();
  const { tr, lang } = useLang();
  const toast = useToast();
  const cart = useCart();
  const [cancelOpen, setCancelOpen] = useState(false);
  const [reason, setReason] = useState('');
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState('');
  const [busy, setBusy] = useState(false);

  const q = useQuery(async () => {
    const o = must(await supabase.from('orders').select('*, shops(id,name,phone,whatsapp,logo_url,address), order_items(*)').eq('id', id!).maybeSingle()) as Order | null;
    const h = must(await supabase.from('order_status_history').select('*').eq('order_id', id!).order('created_at')) as Hist[];
    const r = must(await supabase.from('reviews').select('rating,comment').eq('order_id', id!).maybeSingle()) as { rating: number; comment: string } | null;
    return { o, h, r };
  }, [id]);

  // live updates
  useEffect(() => {
    if (!id) return;
    const ch = supabase.channel(`order-${id}`)
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'orders', filter: `id=eq.${id}` }, () => q.reload(true))
      .subscribe();
    const t = setInterval(() => q.reload(true), 15000);
    return () => { supabase.removeChannel(ch); clearInterval(t); };
  }, [id]); // eslint-disable-line react-hooks/exhaustive-deps

  if (q.loading) return <Spinner />;
  const o = q.data?.o;
  if (!o) return <div className="page"><Empty title={tr('الطلب غير موجود', 'Order not found')} /></div>;
  const hist = q.data!.h;
  const canCancel = o.status === 'PENDING' || o.status === 'ESCALATED' || o.status === 'AWAITING_PAYMENT';
  const platform = o.delivery_mode === 'platform' && o.fulfillment === 'delivery';
  const ended = ['REJECTED', 'CANCELLED'].includes(o.status);
  const flow = STATUS_FLOW.filter((s) => o.fulfillment === 'delivery' || s !== 'OUT_FOR_DELIVERY');
  const reached = (s: OrderStatus) => hist.some((h) => h.to_status === s);
  const currentIdx = flow.findIndex((s) => s === (o.status === 'ESCALATED' ? 'PENDING' : o.status));

  async function cancel() {
    setBusy(true);
    try { await rpc('customer_cancel_order', { p_order: o!.id, p_reason: reason || null }); toast(tr('تم إلغاء الطلب', 'Order cancelled')); setCancelOpen(false); q.reload(); }
    catch (e) { toast(errorMessage(e, tr), 'danger'); } finally { setBusy(false); }
  }
  async function review() {
    setBusy(true);
    try { await rpc('submit_review', { p_order: o!.id, p_rating: rating, p_comment: comment || null }); toast(tr('شكراً على تقييمك', 'Thanks for your review')); q.reload(); }
    catch (e) { toast(errorMessage(e, tr), 'danger'); } finally { setBusy(false); }
  }
  function reorder() {
    cart.clear();
    // items with sizes/add-ons need re-choosing (options may have changed); plain items are re-added
    o!.order_items!.filter((i) => !i.options_text).forEach((i) => cart.add({ id: o!.shop_id, name: o!.shops?.name ?? '' }, { product_id: i.product_id, name: i.product_name, price: Number(i.unit_price) }, i.quantity));
    const withOptions = o!.order_items!.some((i) => i.options_text);
    toast(withOptions ? tr('اتضافت المنتجات — الأصناف اللي ليها أحجام/إضافات اختارها تاني من صفحة المحل', 'Added — re-pick items with sizes/add-ons from the shop page')
      : tr('اتضافت المنتجات للسلة — الأسعار هتتحدث عند الطلب', 'Added to cart — prices refresh at checkout'));
  }

  return (
    <div className="page page-narrow">
      <div className="row-between"><h1>{tr('طلب', 'Order')} #{o.order_number}</h1><StatusBadge status={o.status} /></div>
      <small className="muted">{dateTime(o.created_at, lang)}</small>

      {o.status === 'AWAITING_PAYMENT' && <PrepayPanel o={o} onDone={() => q.reload(true)} />}
      {platform && <CourierCard o={o} />}
      {o.status === 'PENDING' && <div className="alert alert-info" style={{ marginTop: '.8rem' }}><Clock size={16} /> {tr('طلبك وصل للمحل وفي انتظار تأكيده. هيوصلك إشعار أول ما يرد.', 'Your order reached the shop and awaits confirmation.')}</div>}
      {o.status === 'ESCALATED' && <div className="alert alert-warn" style={{ marginTop: '.8rem' }}><AlertTriangle size={16} /> {tr('المحل اتأخر في الرد، وفريق المتابعة بيتواصل معاه دلوقتي. تقدر تستنى أو تلغي الطلب.', 'The shop is late to respond; our team is contacting them. You may wait or cancel.')}</div>}
      {o.estimated_ready_at && ['ACCEPTED', 'PREPARING'].includes(o.status) && <div className="alert alert-ok" style={{ marginTop: '.8rem' }}>⏱️ {tr(`طلبك متوقع يجهز حوالي الساعة ${new Date(o.estimated_ready_at).toLocaleTimeString('ar-EG', { hour: 'numeric', minute: '2-digit' })}`, `Expected ready around ${new Date(o.estimated_ready_at).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}`)}</div>}
      {o.status === 'REJECTED' && <div className="alert alert-danger" style={{ marginTop: '.8rem' }}>{tr('المحل اعتذر عن الطلب', 'The shop declined the order')}{o.reject_reason ? `: ${o.reject_reason}` : ''}</div>}
      {o.status === 'CANCELLED' && <div className="alert alert-danger" style={{ marginTop: '.8rem' }}>{tr('الطلب اتلغى', 'Order cancelled')}{o.cancel_reason ? `: ${o.cancel_reason}` : ''}</div>}

      {!ended && (
        <div className="card">
          <div className="steps">
            {flow.map((s, i) => {
              const h = [...hist].reverse().find((x) => x.to_status === s || (s === 'PENDING' && x.to_status === 'ESCALATED'));
              const done = reached(s) && i < currentIdx || o.status === 'COMPLETED';
              const cur = i === currentIdx && o.status !== 'COMPLETED';
              return (
                <div key={s} className={`step ${done ? 'done' : ''} ${cur ? 'current' : ''}`}>
                  <span className="ball">{done ? <Check size={16} /> : i + 1}</span>
                  <div><b>{statusLabel(s, tr)}</b>{h && <small className="muted">{timeOnly(h.created_at, lang)}</small>}</div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      <div className="card">
        <div className="card-title"><Link to={`/shop/${o.shop_id}`}><h3>{o.shops?.name}</h3></Link>
          <div className="row">
            {!platform && o.shops?.phone && <a className="btn btn-soft btn-sm" href={telHref(o.shops.phone)}><Phone size={15} /> {tr('اتصال', 'Call')}</a>}
            {!platform && o.shops?.whatsapp && <a className="btn btn-soft btn-sm" href={waHref(o.shops.whatsapp, `${tr('بخصوص طلب', 'About order')} #${o.order_number}`)} target="_blank" rel="noopener"><MessageCircle size={15} /></a>}
          </div>
        </div>
        <div className="order-items">
          {o.order_items?.map((i) => <div key={i.id}><span>{i.quantity} × {i.product_name}{i.options_text && <small className="opt-text">{i.options_text}</small>}</span><b>{money(i.line_total, lang)}</b></div>)}
        </div>
        <div className="kv"><span>{tr('المنتجات', 'Subtotal')}</span><b>{money(o.subtotal, lang)}</b></div>
        {Number(o.discount) > 0 && <div className="kv"><span>{tr('خصم', 'Discount')}</span><b>− {money(o.discount, lang)}</b></div>}
        {o.fulfillment === 'delivery' && <div className="kv"><span>{tr('التوصيل', 'Delivery')}{o.delivery_km != null && <small className="muted"> ({o.delivery_km} {tr('كم', 'km')})</small>}</span><b>{money(o.delivery_fee, lang)}</b></div>}
        <div className="kv total-line"><span>{tr('الإجمالي (كاش)', 'Total (cash)')}</span><span>{money(o.total, lang)}</span></div>
        <div className="divider" />
        <div className="kv"><span>{tr('الاستلام', 'Fulfillment')}</span><b>{o.fulfillment === 'delivery' ? tr('توصيل', 'Delivery') : tr('استلام من المحل', 'Pickup')}</b></div>
        {o.delivery_address && <div className="kv"><span>{tr('العنوان', 'Address')}</span><b>{o.delivery_address}</b></div>}
        {o.notes && <div className="kv"><span>{tr('ملاحظات', 'Notes')}</span><b>{o.notes}</b></div>}
      </div>

      {canCancel && <button className="btn btn-ghost btn-block" style={{ color: 'var(--red)', marginTop: '1rem' }} onClick={() => setCancelOpen(true)}><X size={17} /> {tr('إلغاء الطلب', 'Cancel order')}</button>}

      {o.status === 'COMPLETED' && (
        <div className="card">
          {q.data!.r ? <><h3>{tr('تقييمك', 'Your review')}</h3><StarInput value={q.data!.r.rating} onChange={() => {}} />{q.data!.r.comment && <p style={{ textAlign: 'center' }}>{q.data!.r.comment}</p>}</> : <>
            <h3 style={{ textAlign: 'center' }}>{tr('قيّم تجربتك مع المحل', 'Rate the shop')}</h3>
            <StarInput value={rating} onChange={setRating} />
            <textarea className="input" style={{ marginTop: '.7rem' }} value={comment} onChange={(e) => setComment(e.target.value)} placeholder={tr('رأيك يفرق (اختياري)', 'Your feedback (optional)')} maxLength={1000} />
            <button className="btn btn-block" style={{ marginTop: '.6rem' }} disabled={!rating || busy} onClick={review}>{tr('إرسال التقييم', 'Submit review')}</button>
          </>}
        </div>
      )}
      {['COMPLETED', 'CANCELLED', 'REJECTED'].includes(o.status) && <Link to="/cart" onClick={reorder} className="btn btn-soft btn-block" style={{ marginTop: '1rem' }}>{tr('اطلب نفس الطلب تاني', 'Order again')}</Link>}
      <Link to="/support" state={{ orderId: o.id }} className="btn btn-ghost btn-block" style={{ marginTop: '.6rem' }}>{tr('عندك مشكلة في الطلب؟ قدم شكوى', 'Problem with this order? File a complaint')}</Link>

      <Modal open={cancelOpen} onClose={() => setCancelOpen(false)} title={tr('إلغاء الطلب', 'Cancel order')}
        footer={<><button className="btn btn-ghost" onClick={() => setCancelOpen(false)}>{tr('رجوع', 'Back')}</button>
          <button className="btn btn-danger" disabled={busy} onClick={cancel}>{tr('تأكيد الإلغاء', 'Confirm cancel')}</button></>}>
        <p>{tr('تقدر تلغي الطلب طالما المحل لسه مأكدهوش.', 'You can cancel while the shop has not confirmed.')}</p>
        <label className="field"><span>{tr('السبب (اختياري)', 'Reason (optional)')}</span>
          <input className="input" value={reason} onChange={(e) => setReason(e.target.value)} /></label>
      </Modal>
    </div>
  );
}
