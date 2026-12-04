import { useEffect, useState } from 'react';
import { Bike, Wallet, Phone, Navigation, Store, User, Check, X, Package } from 'lucide-react';
import { supabase, must, rpc } from '../../lib/supabase';
import { useLang } from '../../lib/i18n';
import { useAuth } from '../../lib/auth';
import { useNotifications } from '../../lib/notify';
import { useQuery, useRefreshable } from '../../lib/data';
import { dateTime, localPhone, money, telHref, timeOnly } from '../../lib/format';
import { gmapsLink } from '../../lib/geo';
import { stopAlarm } from '../../lib/sound';
import type { Order } from '../../lib/types';
import { DashLayout } from '../../components/Layout';
import { PushCard } from '../../components/PushCard';
import { Badge, Empty, Modal, Spinner, StatCard, StatusBadge, Tabs, useAction } from '../../components/ui';

type COrder = Order & { shops: { id: string; name: string; phone: string; address: string; lat: number | null; lng: number | null } };
interface Ledger { today_delivered: number; today_earnings: number; total_delivered: number; total_refused: number; total_earnings: number;
  paid_to_shops: number; collected: number; owed_to_platform: number; settled: number; balance: number; active: number }

export default function CourierApp() {
  const { tr, lang } = useLang();
  const { session } = useAuth();
  const { pulse } = useNotifications();
  const [tab, setTab] = useState<'active' | 'done' | 'money'>('active');
  const { busy, run } = useAction();
  const me = useQuery(async () => must(await supabase.from('couriers').select('*').eq('user_id', session!.user.id).maybeSingle()) as { is_available: boolean; is_active: boolean } | null, [session?.user.id]);
  const orders = useQuery(async () => must(await supabase.from('orders').select('*, order_items(*), shops(id,name,phone,address,lat,lng)')
    .eq('courier_id', session!.user.id).order('created_at', { ascending: false }).limit(80)) as COrder[], [session?.user.id]);
  const ledger = useQuery(() => rpc<Ledger>('courier_ledger'), [session?.user.id]);
  useRefreshable(async () => { await Promise.all([orders.reload(true), ledger.reload(true)]); });
  useEffect(() => { if (pulse) { orders.reload(true); ledger.reload(true); } }, [pulse]); // eslint-disable-line
  useEffect(() => {
    const uid = session?.user.id; if (!uid) return;
    const ch = supabase.channel(`courier-${uid}`).on('postgres_changes', { event: '*', schema: 'public', table: 'orders', filter: `courier_id=eq.${uid}` }, () => { orders.reload(true); ledger.reload(true); }).subscribe();
    const t = setInterval(() => orders.reload(true), 15000);
    return () => { supabase.removeChannel(ch); clearInterval(t); };
  }, [session?.user.id]); // eslint-disable-line

  const active = (orders.data ?? []).filter((o) => ['ACCEPTED', 'PREPARING', 'READY', 'OUT_FOR_DELIVERY'].includes(o.status));
  const done = (orders.data ?? []).filter((o) => !['ACCEPTED', 'PREPARING', 'READY', 'OUT_FOR_DELIVERY'].includes(o.status));
  const available = !!me.data?.is_available;

  return (
    <DashLayout section={tr('تطبيق الطيار', 'Courier app')} title={tr('🛵 تطبيق الطيار', '🛵 Courier')} nav={[
      { to: '/courier', end: true, label: tr('الأوردرات', 'Deliveries'), icon: <Bike size={18} />, count: active.length },
    ]} actions={me.data && (
      <button className={`pill-switch ${available ? 'on' : 'off'}`} disabled={busy === 'av'}
        onClick={() => run('av', async () => { await rpc('courier_set_available', { p_available: !available }); me.reload(true); })}>
        {available ? tr('● متاح', '● Available') : tr('● مش متاح', '● Offline')}
      </button>)}>
      {me.loading ? <Spinner /> : !me.data?.is_active ? (
        <Empty title={tr('حسابك مش مفعّل كطيار', 'Your courier account is not active')} hint={tr('كلّم الإدارة علشان تفعّله', 'Contact the admin')} />
      ) : (<>
        <PushCard who="courier" />
        {!available && <div className="alert alert-warn">{tr('انت "مش متاح" دلوقتي. دوس الزرار فوق لما تبدأ الشغل علشان الإدارة تبعتلك أوردرات.', 'You are offline. Switch to available to receive deliveries.')}</div>}
        {ledger.data && <div className="stats">
          <StatCard label={tr('أوردرات النهارده', 'Today')} value={ledger.data.today_delivered} icon={<Check />} />
          <StatCard label={tr('مكسبك النهارده', "Today's earnings")} value={money(ledger.data.today_earnings, lang)} icon={<Wallet />} />
          <StatCard label={tr('اللي معاك للمنصة', 'Cash you owe')} value={money(ledger.data.balance, lang)} icon={<Wallet />} tone={ledger.data.balance > 0 ? 'warn' : 'brand'}
            hint={ledger.data.balance < 0 ? tr('المنصة عليها لك', 'Platform owes you') : ''} />
        </div>}
        <Tabs value={tab} onChange={setTab} items={[
          { id: 'active', label: tr('شغال عليها', 'Active'), count: active.length },
          { id: 'done', label: tr('خلصت', 'Done') },
          { id: 'money', label: tr('حسابي', 'My account') },
        ]} />
        {orders.loading ? <Spinner /> : tab === 'active' ? (
          active.length ? <div className="list">{active.map((o) => <DeliveryCard key={o.id} o={o} onChange={() => { orders.reload(true); ledger.reload(true); }} />)}</div>
            : <Empty icon={<Bike size={32} />} title={tr('مفيش أوردرات دلوقتي', 'No deliveries right now')} hint={tr('أول ما الإدارة تكلّفك بأوردر هيرن عندك ويظهر هنا', 'New deliveries ring and appear here')} />
        ) : tab === 'done' ? (
          done.length ? <div className="table-wrap"><table className="table">
            <thead><tr><th>#</th><th>{tr('المحل', 'Shop')}</th><th>{tr('الحالة', 'Status')}</th><th>{tr('دفعت للمحل', 'Paid shop')}</th><th>{tr('حصّلت', 'Collected')}</th><th>{tr('أجرك', 'Your fee')}</th><th>{tr('الوقت', 'Time')}</th></tr></thead>
            <tbody>{done.map((o) => <tr key={o.id}><td>{o.order_number}</td><td>{o.shops?.name}</td><td>{o.refused ? <Badge tone="danger">{tr('رفض الاستلام', 'Refused')}</Badge> : <StatusBadge status={o.status} />}</td>
              <td>{money(o.courier_paid_shop ?? 0, lang)}</td><td>{money(o.courier_collected ?? 0, lang)}</td><td>{o.status === 'COMPLETED' ? money(o.courier_fee ?? 0, lang) : '—'}</td><td><small>{dateTime(o.delivered_at ?? o.updated_at, lang)}</small></td></tr>)}</tbody>
          </table></div> : <Empty title={tr('لسه مفيش أوردرات خلصت', 'Nothing yet')} />
        ) : ledger.data && (
          <div className="card" style={{ marginTop: 0 }}>
            <div className="kv"><span>{tr('أوردرات اتسلمت', 'Delivered')}</span><b>{ledger.data.total_delivered}</b></div>
            <div className="kv"><span>{tr('أوردرات العميل رفضها', 'Refused by customer')}</span><b>{ledger.data.total_refused}</b></div>
            <div className="kv"><span>{tr('مكسبك الكلي', 'Total earnings')}</span><b>{money(ledger.data.total_earnings, lang)}</b></div>
            <div className="divider" />
            <div className="kv"><span>{tr('حصّلت من العملاء', 'Collected from customers')}</span><b>{money(ledger.data.collected, lang)}</b></div>
            <div className="kv"><span>{tr('دفعت للمحلات', 'Paid to shops')}</span><b>− {money(ledger.data.paid_to_shops, lang)}</b></div>
            <div className="kv"><span>{tr('أجرك', 'Your earnings')}</span><b>− {money(ledger.data.total_earnings, lang)}</b></div>
            <div className="kv"><span>{tr('سلّمت للإدارة', 'Handed to admin')}</span><b>− {money(ledger.data.settled, lang)}</b></div>
            <div className="divider" />
            <div className="kv total-line"><span>{ledger.data.balance >= 0 ? tr('المطلوب تسلّمه للإدارة', 'To hand over') : tr('الإدارة عليها لك', 'Platform owes you')}</span><span>{money(Math.abs(ledger.data.balance), lang)}</span></div>
          </div>
        )}
      </>)}
    </DashLayout>
  );
}

function DeliveryCard({ o, onChange }: { o: COrder; onChange: () => void }) {
  const { tr, lang } = useLang();
  const { busy, run } = useAction();
  const food = Number(o.subtotal) - Number(o.discount);
  const prepaid = o.payment_status === 'prepaid';
  const [step, setStep] = useState<null | 'pickup' | 'deliver' | 'refuse'>(null);
  const [amount, setAmount] = useState('');
  const [note, setNote] = useState('');
  const picked = o.status === 'OUT_FOR_DELIVERY';
  const open = (s: 'pickup' | 'deliver' | 'refuse') => { stopAlarm(); setStep(s); setAmount(s === 'pickup' ? String(food) : s === 'deliver' ? String(prepaid ? 0 : o.total) : ''); setNote(''); };

  return (
    <div className={`order-card st-${o.status}`}>
      <div className="row-between"><div className="row"><b style={{ fontSize: '1.1rem' }}>#{o.order_number}</b><StatusBadge status={o.status} />{prepaid && <Badge tone="ok">{tr('مدفوع مقدماً', 'Prepaid')}</Badge>}</div>
        <small className="muted">{timeOnly(o.courier_assigned_at ?? o.created_at, lang)}</small></div>
      <div className="deliv-leg">
        <div className="deliv-ic"><Store size={18} /></div>
        <div style={{ flex: 1, minWidth: 0 }}>
          <b>{tr('استلم من', 'Pick up from')}: {o.shops?.name}</b>
          <div className="muted" style={{ fontSize: '.85rem' }}>{o.shops?.address}</div>
          {o.estimated_ready_at && !picked && <small>⏱️ {tr('هيجهز حوالي', 'Ready around')} {timeOnly(o.estimated_ready_at, lang)}</small>}
          <div className="row" style={{ gap: '.35rem', marginTop: '.35rem' }}>
            <a className="btn btn-soft btn-sm" href={telHref(o.shops.phone)}><Phone size={14} /> {tr('اتصل بالمحل', 'Call shop')}</a>
            {o.shops?.lat && o.shops?.lng && <a className="btn btn-ghost btn-sm" href={gmapsLink(o.shops.lat, o.shops.lng)} target="_blank" rel="noopener"><Navigation size={14} /> {tr('الطريق', 'Route')}</a>}
          </div>
        </div>
        <div className="deliv-money"><small>{tr('ادفع للمحل', 'Pay shop')}</small><b>{money(food, lang)}</b></div>
      </div>
      <div className="deliv-leg">
        <div className="deliv-ic" style={{ background: 'var(--orange)' }}><User size={18} /></div>
        <div style={{ flex: 1, minWidth: 0 }}>
          <b>{tr('سلّم لـ', 'Deliver to')}: {o.customer_name}</b>
          <div className="muted" style={{ fontSize: '.85rem' }}>{o.delivery_address}{o.delivery_km != null && <b> • 📏 {o.delivery_km} {tr('كم', 'km')}</b>}</div>
          {o.notes && <small>📝 {o.notes}</small>}
          <div className="row" style={{ gap: '.35rem', marginTop: '.35rem' }}>
            <a className="btn btn-soft btn-sm" href={telHref(o.customer_phone)}><Phone size={14} /> {localPhone(o.customer_phone)}</a>
            {o.delivery_lat && o.delivery_lng && <a className="btn btn-ghost btn-sm" href={gmapsLink(o.delivery_lat, o.delivery_lng)} target="_blank" rel="noopener"><Navigation size={14} /> {tr('الطريق', 'Route')}</a>}
          </div>
        </div>
        <div className="deliv-money"><small>{prepaid ? tr('مدفوع', 'Prepaid') : tr('حصّل', 'Collect')}</small><b>{prepaid ? '0' : money(o.total, lang)}</b></div>
      </div>
      <div className="order-items">{o.order_items?.map((i) => <div key={i.id}><span><Package size={12} /> {i.quantity} × {i.product_name}{i.options_text && <small className="opt-text">↳ {i.options_text}</small>}</span></div>)}</div>
      <div className="row" style={{ marginTop: '.6rem' }}>
        {o.receipt_disputed_at ? <div className="alert alert-danger" style={{ flex: 1, margin: 0 }}>⚠️ {tr('العميل بيقول إنه ما استلمش الطلب', 'The customer says they did not receive it')}{o.receipt_dispute_note ? `: ${o.receipt_dispute_note}` : ''} — {tr('الإدارة هتتواصل معاك', 'the admin will contact you')}</div>
        : o.handed_over_at ? <div className="alert alert-info" style={{ flex: 1, margin: 0 }}>⏳ {tr('سلّمت الطلب — مستنيين العميل يأكد الاستلام، وبعدها أجرك يتحسب.', 'Handed over — waiting for the customer to confirm; then your fee counts.')}</div>
        : !picked ? <button className="btn btn-lg" style={{ flex: 1 }} onClick={() => open('pickup')}><Check /> {tr('استلمت الطلب من المحل — الطلب في الطريق', 'Picked up — on the way')}</button> : (<>
          <button className="btn btn-lg" style={{ flex: 2 }} onClick={() => open('deliver')}><Check /> {tr('سلّمت الطلب وحصّلت', 'Handed over & collected')}</button>
          <button className="btn btn-lg btn-ghost" style={{ flex: 1, color: 'var(--red)' }} onClick={() => open('refuse')}><X /> {tr('العميل رفض', 'Refused')}</button>
        </>)}
      </div>
      <small className="muted">{tr(`أجرك في الأوردر ده: ${o.courier_fee ?? 0} ج.م`, `Your fee: EGP ${o.courier_fee ?? 0}`)}</small>

      <Modal open={!!step} onClose={() => setStep(null)} title={step === 'pickup' ? tr('تأكيد الاستلام من المحل', 'Confirm pickup') : step === 'deliver' ? tr('تأكيد التسليم', 'Confirm delivery') : tr('العميل رفض الاستلام', 'Customer refused')}
        footer={<button className={`btn ${step === 'refuse' ? 'btn-danger' : ''}`} disabled={!!busy || (step === 'refuse' ? !note.trim() : amount === '')} onClick={() => run(step!, async () => {
          if (step === 'pickup') await rpc('courier_pickup', { p_order: o.id, p_paid_to_shop: Number(amount) });
          else if (step === 'deliver') await rpc('courier_deliver', { p_order: o.id, p_collected: Number(amount) });
          else await rpc('courier_report_refused', { p_order: o.id, p_note: note });
          setStep(null); onChange();
        }, step === 'deliver' ? tr('عاش! 🎉 مستنيين العميل يأكد الاستلام', 'Done 🎉 waiting for the customer to confirm') : tr('تم', 'Done'))}>{tr('تأكيد', 'Confirm')}</button>}>
        {step === 'refuse' ? (<>
          <p className="muted">{tr('الطلب هيتلغي ويترجع للمحل حسب الاتفاق، والعميل هيتسجل عليه رفض. بعد مرتين لازم يدفع مقدماً.', 'The order is cancelled and counted against the customer; after two refusals they must prepay.')}</p>
          <label className="field"><span>{tr('إيه اللي حصل؟', 'What happened?')}</span><input className="input" value={note} onChange={(e) => setNote(e.target.value)} placeholder={tr('مثلاً: مردش على التليفون / رفض يستلم', 'e.g. no answer / refused')} /></label>
        </>) : (<>
          <label className="field"><span>{step === 'pickup' ? tr('دفعت للمحل كام؟', 'Amount paid to the shop') : tr('حصّلت من العميل كام؟', 'Amount collected')}</span>
            <input className="input" type="number" min="0" step="0.5" value={amount} onChange={(e) => setAmount(e.target.value)} /></label>
          <small className="muted">{step === 'pickup' ? tr(`المفروض ${food} ج.م (تمن الأكل)`, `Expected EGP ${food}`) : prepaid ? tr('الطلب ده مدفوع مقدماً — متحصّلش حاجة', 'Prepaid — collect nothing') : tr(`المفروض ${o.total} ج.م`, `Expected EGP ${o.total}`)}</small>
        </>)}
      </Modal>
    </div>
  );
}
