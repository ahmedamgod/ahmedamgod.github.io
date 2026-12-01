import { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Headphones, Phone, PhoneCall, Bike, Wallet, Lock, Unlock, UserCheck, MessageSquare, BellRing, Ban, AlertTriangle, ListChecks, Users, CheckCircle2, MessageCircle,
} from 'lucide-react';
import { supabase, rpc } from '../../lib/supabase';
import { useLang } from '../../lib/i18n';
import { useAuth } from '../../lib/auth';
import { useQuery, useTimers } from '../../lib/data';
import { dateTime, localPhone, money, telHref, timeOnly, waHref } from '../../lib/format';
import { chime } from '../../lib/sound';
import type { OrderStatus } from '../../lib/types';
import { DashLayout } from '../../components/Layout';
import { Badge, Elapsed, Empty, Modal, Spinner, StatusBadge, useAction, useServerTick } from '../../components/ui';
import EmployeePerformance from './EmployeePerformance';
import { DispatchBoard, PrepayQueue } from './Dispatch';

interface QRow {
  order_id: string; order_number: number; status: OrderStatus; fulfillment: string; total: number; created_at: string;
  escalated_at: string | null; reminder_sent_at: string | null; supervisor_notified_at: string | null; waiting_seconds: number;
  escalation_id: string | null; escalation_status: 'open' | 'in_progress' | 'resolved' | null; escalation_level: string | null;
  assigned_to: string | null; assigned_name: string | null; lock_expires_at: string | null; resolved_at: string | null; resolution: string | null;
  shop_id: string; shop_name: string; shop_phone: string; merchant_name: string; merchant_phone: string;
  customer_name: string; customer_phone: string; items_summary: string; call_count: number; last_call_outcome: string | null; last_call_at: string | null;
}

export const OUTCOMES: { key: string; target: 'merchant' | 'customer'; ar: string; en: string; tone: string }[] = [
  { key: 'merchant_answered', target: 'merchant', ar: 'التاجر رد', en: 'Merchant answered', tone: 'btn-soft' },
  { key: 'merchant_confirmed', target: 'merchant', ar: 'التاجر قال هيأكد الطلب', en: 'Merchant will confirm the order', tone: 'btn' },
  { key: 'merchant_needs_more_time', target: 'merchant', ar: 'التاجر محتاج وقت إضافي', en: 'Merchant needs more time', tone: 'btn-soft' },
  { key: 'merchant_rejected', target: 'merchant', ar: 'التاجر قال هيرفض الطلب', en: 'Merchant will reject the order', tone: 'btn-ghost' },
  { key: 'merchant_no_answer', target: 'merchant', ar: 'التاجر مردش', en: 'Merchant did not answer', tone: 'btn-orange' },
  { key: 'merchant_invalid_number', target: 'merchant', ar: 'رقم التاجر غلط', en: 'Merchant number invalid', tone: 'btn-danger' },
  { key: 'customer_informed_delay', target: 'customer', ar: 'تم إبلاغ العميل بالتأخير', en: 'Customer informed of delay', tone: 'btn-soft' },
  { key: 'customer_wants_to_wait', target: 'customer', ar: 'العميل هيستنى', en: 'Customer will wait', tone: 'btn-soft' },
  { key: 'customer_requested_cancel', target: 'customer', ar: 'العميل طلب الإلغاء', en: 'Customer requested cancellation', tone: 'btn-ghost' },
  { key: 'customer_no_answer', target: 'customer', ar: 'العميل مردش', en: 'Customer did not answer', tone: 'btn-orange' },
];
export const outcomeLabel = (k: string | null, lang: string) => { const o = OUTCOMES.find((x) => x.key === k); return o ? (lang === 'ar' ? o.ar : o.en) : k ?? ''; };

export default function ControlCenter() {
  const { tr } = useLang();
  const { session, hasRole } = useAuth();
  const [params, setParams] = useSearchParams();
  const view = params.get('view') ?? 'active';
  const selected = params.get('order');
  const [rows, setRows] = useState<QRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [isSupervisor, setIsSupervisor] = useState(false);
  const timers = useTimers();
  const uid = session?.user.id;

  useEffect(() => { rpc<boolean>('is_supervisor', { p_user: uid }).then(setIsSupervisor).catch(() => setIsSupervisor(false)); }, [uid]);

  const load = useCallback(async () => {
    if (view === 'performance' || view === 'delivery' || view === 'prepay') return;
    try {
      const data = await rpc<QRow[]>('control_center_queue', { p_scope: view === 'mine' ? 'mine' : view === 'resolved' ? 'resolved' : 'active' });
      setRows((prev) => {
        const newEsc = data.filter((r) => r.status === 'ESCALATED' && !prev.some((p) => p.order_id === r.order_id && p.status === 'ESCALATED'));
        if (prev.length && newEsc.length) chime();
        return data;
      });
    } finally { setLoading(false); }
  }, [view]);

  useEffect(() => {
    setLoading(true); load();
    const ch = supabase.channel('control-center')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'order_escalations' }, () => load())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'orders' }, () => load())
      .subscribe();
    // Poll as a fallback; also nudges the idempotent timer function in case the
    // pg_cron job is not configured (pg_cron remains the primary scheduler).
    const t = setInterval(() => { rpc('process_order_timers').catch(() => {}); load(); }, 5000);
    return () => { supabase.removeChannel(ch); clearInterval(t); };
  }, [load]);

  const counts = useMemo(() => ({
    escalated: rows.filter((r) => r.status === 'ESCALATED').length,
    pending: rows.filter((r) => r.status === 'PENDING').length,
  }), [rows]);

  const nav = [
    { to: '/control?view=active', label: tr('الطلبات المفتوحة', 'Open orders'), icon: <ListChecks size={18} />, count: view === 'active' ? counts.escalated : undefined },
    { to: '/control?view=mine', label: tr('طلبات معايا', 'My orders'), icon: <UserCheck size={18} /> },
    { to: '/control?view=delivery', label: tr('التوصيل (الطيارين)', 'Delivery dispatch'), icon: <Bike size={18} /> },
    { to: '/control?view=prepay', label: tr('الدفع المسبق', 'Prepayments'), icon: <Wallet size={18} /> },
    { to: '/control?view=resolved', label: tr('اتحلت (24 ساعة)', 'Resolved (24h)'), icon: <CheckCircle2 size={18} /> },
    ...(isSupervisor ? [{ to: '/control?view=performance', label: tr('أداء الموظفين', 'Employee performance'), icon: <Users size={18} /> }] : []),
  ];
  const select = (id: string | null) => { const p = new URLSearchParams(params); if (id) p.set('order', id); else p.delete('order'); setParams(p); };

  return (
    <DashLayout section={tr('مركز متابعة الطلبات', 'Order Control Center')} title={tr('مركز متابعة الطلبات – ORDER CONTROL CENTER', 'Order Control Center')} nav={nav}>
      {view === 'performance' ? <EmployeePerformance /> : view === 'delivery' ? <DispatchBoard /> : view === 'prepay' ? <PrepayQueue /> : (<>
        {view === 'active' && <div className="stats">
          <div className="stat stat-danger"><div className="stat-icon"><AlertTriangle /></div><div><div className="stat-value">{counts.escalated}</div><div className="stat-label">{tr(`متأخر > ${timers?.escalation_seconds ?? 60} ثانية (مُصعّد)`, `Escalated (> ${timers?.escalation_seconds ?? 60}s)`)}</div></div></div>
          <div className="stat stat-warn"><div className="stat-icon"><Headphones /></div><div><div className="stat-value">{counts.pending}</div><div className="stat-label">{tr('في انتظار رد التاجر', 'Waiting for merchant')}</div></div></div>
          <div className="stat"><div className="stat-icon"><UserCheck /></div><div><div className="stat-value">{rows.filter((r) => r.assigned_to === uid && r.escalation_status !== 'resolved').length}</div><div className="stat-label">{tr('معايا دلوقتي', 'Assigned to me')}</div></div></div>
        </div>}
        <div className={`cc-layout ${selected ? 'has-sel' : ''}`}>
          <div className="list">
            {loading ? <Spinner /> : rows.length === 0 ? <Empty icon={<CheckCircle2 size={32} />} title={tr('مفيش طلبات محتاجة متابعة 👌', 'Nothing needs follow-up 👌')} /> :
              rows.map((r) => <QueueItem key={r.order_id} r={r} sel={selected === r.order_id} onClick={() => select(r.order_id)} me={uid} />)}
          </div>
          <div>
            {selected && <button className="btn btn-ghost btn-sm" style={{ marginBottom: '.6rem' }} onClick={() => select(null)}>{tr('← رجوع للقائمة', '← Back to list')}</button>}
            {selected ? <OrderPanel key={selected} orderId={selected} me={uid!} isSupervisor={isSupervisor || hasRole('super_admin')} onChanged={load} />
              : <div className="card"><Empty icon={<Headphones size={32} />} title={tr('اختار طلب من القائمة', 'Select an order')} hint={tr('الطلبات المتأخرة بتظهر فوق باللون الأحمر', 'Escalated orders appear first in red')} /></div>}
          </div>
        </div>
      </>)}
    </DashLayout>
  );
}

function QueueItem({ r, sel, onClick, me }: { r: QRow; sel: boolean; onClick: () => void; me?: string }) {
  const { tr, lang } = useLang();
  const now = useServerTick();
  const lockActive = r.assigned_to && r.lock_expires_at && new Date(r.lock_expires_at).getTime() > now;
  return (
    <div className={`cc-item ${sel ? 'sel' : ''} ${r.status === 'ESCALATED' ? 'esc' : ''} ${r.escalation_level === 'supervisor' && r.escalation_status !== 'resolved' ? 'sup' : ''}`} onClick={onClick} role="button" tabIndex={0}
      onKeyDown={(e) => e.key === 'Enter' && onClick()}>
      <div className="row-between">
        <b>#{r.order_number} • {r.shop_name}</b>
        {r.escalation_status === 'resolved' ? <Badge tone="ok">{r.resolution}</Badge> : <Elapsed since={r.created_at} warnAt={60} dangerAt={180} />}
      </div>
      <div className="row-between" style={{ marginTop: '.25rem' }}>
        <small className="muted">{r.customer_name} • {money(r.total, lang)}</small>
        <StatusBadge status={r.status} />
      </div>
      <div className="row" style={{ marginTop: '.35rem', gap: '.35rem' }}>
        {r.escalation_level === 'supervisor' && r.escalation_status !== 'resolved' && <Badge tone="danger">{tr('تنبيه مشرف', 'Supervisor')}</Badge>}
        {lockActive ? <Badge tone={r.assigned_to === me ? 'brand' : 'info'}><Lock size={11} /> {r.assigned_to === me ? tr('معاك', 'You') : r.assigned_name}</Badge>
          : r.status === 'ESCALATED' && <Badge tone="warn">{tr('محدش استلمه', 'Unassigned')}</Badge>}
        {r.call_count > 0 && <Badge><PhoneCall size={11} /> {r.call_count} • {outcomeLabel(r.last_call_outcome, lang)}</Badge>}
      </div>
    </div>
  );
}

interface Detail {
  order: any; shop: any; items: any[]; history: any[]; activity: any[]; calls: any[]; notes: any[]; escalation: any | null; assignments: any[]; server_now: string;
}

function OrderPanel({ orderId, me, isSupervisor, onChanged }: { orderId: string; me: string; isSupervisor: boolean; onChanged: () => void }) {
  const { tr, lang } = useLang();
  const { busy, run } = useAction();
  const now = useServerTick();
  const d = useQuery(() => rpc<Detail>('control_center_order', { p_order: orderId }), [orderId]);
  const [callTarget, setCallTarget] = useState<null | 'merchant' | 'customer'>(null);
  const [outcome, setOutcome] = useState<string | null>(null);
  const [callNotes, setCallNotes] = useState('');
  const [note, setNote] = useState('');
  const [msg, setMsg] = useState('');
  const [cancelOpen, setCancelOpen] = useState(false);
  const [cancelReason, setCancelReason] = useState('');
  const [assignOpen, setAssignOpen] = useState(false);
  const employees = useQuery(async () => {
    if (!isSupervisor) return [];
    return rpc<{ employee_id: string; full_name: string; is_active: boolean }[]>('employee_performance', { p_from: new Date(Date.now() - 864e5).toISOString() });
  }, [isSupervisor]);

  useEffect(() => {
    const ch = supabase.channel(`cc-order-${orderId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'orders', filter: `id=eq.${orderId}` }, () => d.reload(true))
      .on('postgres_changes', { event: '*', schema: 'public', table: 'order_escalations', filter: `order_id=eq.${orderId}` }, () => d.reload(true))
      .subscribe();
    const t = setInterval(() => d.reload(true), 8000);
    return () => { supabase.removeChannel(ch); clearInterval(t); };
  }, [orderId]); // eslint-disable-line react-hooks/exhaustive-deps

  if (d.loading) return <div className="card"><Spinner /></div>;
  if (!d.data) return <div className="card"><Empty title={d.error ?? '—'} /></div>;
  const { order: o, shop, items, escalation: e } = d.data;
  const waitingMerchant = o.status === 'PENDING' || o.status === 'ESCALATED';
  const lockActive = e?.assigned_to && e.lock_expires_at && new Date(e.lock_expires_at).getTime() > now;
  const mine = lockActive && e.assigned_to === me;
  const canAct = !!mine || (isSupervisor && !!e && e.status !== 'resolved');
  const refresh = () => { d.reload(true); onChanged(); };
  const hasCancelRequest = d.data.calls.some((c) => c.outcome === 'customer_requested_cancel');

  const timeline = [
    ...d.data.history.map((h) => ({ t: h.created_at, k: 'h', text: `${h.from_status ?? '—'} → ${h.to_status}`, sub: [h.actor_role, h.actor_name, h.note].filter(Boolean).join(' • ') })),
    ...d.data.activity.filter((a) => !['call_logged', 'note_added'].includes(a.event)).map((a) => ({ t: a.created_at, k: 'a', text: a.event, sub: [a.actor_name, a.details?.message].filter(Boolean).join(' • ') })),
    ...d.data.calls.map((c) => ({ t: c.attempted_at, k: 'c', text: `📞 ${c.target === 'merchant' ? tr('اتصال بالتاجر', 'Call merchant') : tr('اتصال بالعميل', 'Call customer')}: ${outcomeLabel(c.outcome, lang)}`, sub: [c.employee_name, c.notes].filter(Boolean).join(' • ') })),
    ...d.data.notes.map((n) => ({ t: n.created_at, k: 'n', text: `📝 ${n.note}`, sub: n.employee_name })),
  ].sort((a, b) => a.t.localeCompare(b.t));

  const saveCall = () => run('call', async () => {
    await rpc('support_log_call', { p_order: orderId, p_target: callTarget, p_outcome: outcome, p_notes: callNotes || null });
    setCallTarget(null); setOutcome(null); setCallNotes(''); refresh();
  }, tr('تم تسجيل نتيجة المكالمة', 'Call result recorded'));

  return (
    <div>
      <div className="card" style={{ marginTop: 0 }}>
        <div className="row-between">
          <div className="row"><h2 style={{ margin: 0 }}>#{o.order_number}</h2><StatusBadge status={o.status} />
            {e && <Badge tone={e.status === 'resolved' ? 'ok' : e.level === 'supervisor' ? 'danger' : 'warn'}>{e.status === 'resolved' ? tr('اتحل', 'Resolved') : e.level === 'supervisor' ? tr('مستوى المشرف', 'Supervisor level') : tr('مُصعّد', 'Escalated')}</Badge>}</div>
          <div style={{ textAlign: 'end' }}><small className="muted">{tr('مدة الانتظار', 'Waiting')}</small><br />
            {waitingMerchant ? <span style={{ fontSize: '1.4rem' }}><Elapsed since={o.created_at} warnAt={60} dangerAt={180} /></span> : <b>{dateTime(o.responded_at ?? o.cancelled_at, lang)}</b>}</div>
        </div>
        <div className="grid-3" style={{ marginTop: '.6rem', fontSize: '.85rem' }}>
          <div><small className="muted">{tr('وقت الطلب', 'Created')}</small><br /><b>{timeOnly(o.created_at, lang)}</b></div>
          <div><small className="muted">{tr('التذكير', 'Reminder')}</small><br /><b>{timeOnly(o.reminder_sent_at, lang)}</b></div>
          <div><small className="muted">{tr('التصعيد', 'Escalated')}</small><br /><b>{timeOnly(o.escalated_at, lang)}</b></div>
        </div>
        <div className="divider" />
        {e && e.status !== 'resolved' ? (
          <div className="row-between">
            <span>{lockActive ? <><Lock size={15} /> {tr('مع:', 'Held by:')} <b>{mine ? tr('أنت', 'You') : e.assigned_name}</b> <small className="muted">({tr('القفل لحد', 'lock until')} {timeOnly(e.lock_expires_at, lang)})</small></>
              : <><Unlock size={15} /> {tr('محدش ماسك الطلب', 'Not assigned')}</>}</span>
            <div className="row">
              {!lockActive && <button className="btn" disabled={!!busy} onClick={() => run('claim', async () => { await rpc('support_claim_order', { p_order: orderId }); refresh(); }, tr('الطلب معاك دلوقتي', 'Order claimed'))}><UserCheck size={17} /> {tr('استلم المتابعة', 'Claim order')}</button>}
              {mine && <button className="btn btn-ghost btn-sm" disabled={!!busy} onClick={() => run('rel', async () => { await rpc('support_release_order', { p_order: orderId }); refresh(); })}>{tr('سيب الطلب', 'Release')}</button>}
              {lockActive && !mine && isSupervisor && <button className="btn btn-orange btn-sm" disabled={!!busy} onClick={() => run('force', async () => { await rpc('support_claim_order', { p_order: orderId, p_force: true }); refresh(); }, tr('تم نقل الطلب ليك', 'Taken over'))}>{tr('استلام بالقوة (مشرف)', 'Take over (supervisor)')}</button>}
              {isSupervisor && <button className="btn btn-soft btn-sm" onClick={() => setAssignOpen(true)}>{tr('تكليف موظف', 'Assign')}</button>}
            </div>
          </div>
        ) : !e ? <div className="alert alert-info" style={{ margin: 0 }}>{tr('الطلب لسه في مهلة رد التاجر — هيتحول هنا تلقائياً لو اتأخر.', 'Still within the merchant response window — it will escalate automatically.')}</div>
          : <div className="alert alert-ok" style={{ margin: 0 }}>{tr('تم الحل:', 'Resolved:')} {e.resolution} — {dateTime(e.resolved_at, lang)}</div>}
      </div>

      <div className="grid-2 stack-sm">
        <div className="card">
          <h3>{tr('التاجر', 'Merchant')}</h3>
          <div><b>{shop.name}</b> <span className={`open-dot ${shop.open_now ? '' : 'closed'}`} style={{ fontSize: '.8rem' }}>{shop.open_now ? tr('مفتوح', 'open') : tr('مقفول', 'closed')}</span></div>
          <div className="muted">{shop.owner_name} • <span className="ltr">{localPhone(shop.phone)}</span></div>
          <a className="btn btn-call btn-block" style={{ marginTop: '.6rem' }} href={telHref(shop.phone)} onClick={() => { setCallTarget('merchant'); setOutcome(null); }}>
            <Phone /> <span>{tr('اتصل بالتاجر', 'CALL MERCHANT')}<br /><small style={{ opacity: .85, fontSize: '.72rem' }}>CALL MERCHANT</small></span></a>
          {shop.owner_phone && shop.owner_phone !== shop.phone && <a className="btn btn-soft btn-sm btn-block" style={{ marginTop: '.4rem' }} href={telHref(shop.owner_phone)} onClick={() => setCallTarget('merchant')}>{tr('موبايل صاحب المحل', 'Owner mobile')} <span className="ltr">{localPhone(shop.owner_phone)}</span></a>}
          {shop.backup_phone && <a className="btn btn-orange btn-sm btn-block" style={{ marginTop: '.4rem' }} href={telHref(shop.backup_phone)} onClick={() => setCallTarget('merchant')}>🚨 {tr('رقم الطوارئ', 'Emergency number')} <span className="ltr">{localPhone(shop.backup_phone)}</span></a>}
          {shop.whatsapp && <a className="btn btn-ghost btn-sm btn-block" style={{ marginTop: '.4rem' }} href={waHref(shop.whatsapp, `طلب رقم ${o.order_number} مستني تأكيدك على سوق المنطقة`)} target="_blank" rel="noopener"><MessageCircle size={15} /> WhatsApp</a>}
          {waitingMerchant && canAct && <button className="btn btn-soft btn-sm btn-block" style={{ marginTop: '.4rem' }} disabled={!!busy} onClick={() => run('remind', async () => { await rpc('support_remind_merchant', { p_order: orderId }); refresh(); }, tr('اتبعت تنبيه للتاجر', 'Merchant alerted'))}><BellRing size={15} /> {tr('ابعت تنبيه داخل التطبيق للتاجر', 'Send in-app alert to merchant')}</button>}
        </div>
        <div className="card">
          <h3>{tr('العميل', 'Customer')}</h3>
          <div><b>{o.customer_name}</b></div>
          <div className="muted ltr">{localPhone(o.customer_phone)}</div>
          <a className="btn btn-dark btn-block" style={{ marginTop: '.6rem' }} href={telHref(o.customer_phone)} onClick={() => { setCallTarget('customer'); setOutcome(null); }}><Phone size={17} /> {tr('اتصل بالعميل', 'Call customer')}</a>
          {canAct && waitingMerchant && <div style={{ marginTop: '.6rem' }}>
            <div className="row" style={{ gap: '.3rem', marginBottom: '.3rem' }}>
              {[tr('بنتابع مع المحل، دقايق ويأكد طلبك', 'We are following up with the shop'), tr('المحل مش بيرد، تحب تستنى ولا تلغي؟', 'Shop is not answering — wait or cancel?')].map((m) =>
                <button key={m} className="btn btn-ghost btn-sm" onClick={() => setMsg(m)}>{m.slice(0, 28)}…</button>)}
            </div>
            <div className="row" style={{ flexWrap: 'nowrap' }}>
              <input className="input" value={msg} onChange={(ev) => setMsg(ev.target.value)} placeholder={tr('رسالة للعميل داخل التطبيق', 'In-app message to customer')} />
              <button className="btn btn-sm" disabled={!msg.trim() || !!busy} onClick={() => run('msg', async () => { await rpc('support_message_customer', { p_order: orderId, p_message: msg }); setMsg(''); refresh(); }, tr('اتبعتت', 'Sent'))}><MessageSquare size={15} /></button>
            </div>
          </div>}
        </div>
      </div>

      {callTarget && (
        <div className="card" style={{ border: '2px solid var(--orange)' }}>
          <div className="card-title"><h3>{tr('سجّل نتيجة المكالمة', 'Record call result')} — {callTarget === 'merchant' ? tr('التاجر', 'merchant') : tr('العميل', 'customer')}</h3>
            <button className="btn btn-ghost btn-sm" onClick={() => setCallTarget(null)}>{tr('إغلاق', 'Close')}</button></div>
          <p className="muted" style={{ fontSize: '.85rem' }}>{tr('الضغط على زر الاتصال بيفتح تطبيق الهاتف فقط ومش بيسجل أي حاجة. اختار النتيجة الفعلية بعد المكالمة.', 'Pressing call only opens the phone dialer and records nothing. Choose the actual result after the call.')}</p>
          {!canAct && <div className="alert alert-warn">{tr('لازم تستلم الطلب الأول علشان تسجل.', 'Claim the order first to record.')}</div>}
          <div className="outcomes">
            {OUTCOMES.filter((x) => x.target === callTarget).map((x) => (
              <button key={x.key} className={`btn ${x.tone} ${outcome === x.key ? 'selected' : ''}`} onClick={() => setOutcome(x.key)}>{lang === 'ar' ? x.ar : x.en}</button>))}
          </div>
          {outcome === 'merchant_confirmed' && <div className="alert alert-info" style={{ marginTop: '.6rem' }}>{tr('مهم: الطلب مش هيتقبل غير لما التاجر يضغط "قبول" بنفسه من لوحة التحكم. هيتبعتله تنبيه بكده.', 'Important: the order is only accepted when the merchant taps "Accept" in their dashboard. They will be alerted.')}</div>}
          <textarea className="input" style={{ marginTop: '.6rem', minHeight: 60 }} value={callNotes} onChange={(ev) => setCallNotes(ev.target.value)} placeholder={tr('ملاحظات المكالمة (اختياري)', 'Call notes (optional)')} />
          <button className="btn btn-block" style={{ marginTop: '.5rem' }} disabled={!outcome || !canAct || busy === 'call'} onClick={saveCall}>{tr('حفظ النتيجة', 'Save result')}</button>
        </div>
      )}

      <div className="card">
        <h3>{tr('تفاصيل الطلب', 'Order details')}</h3>
        <div className="order-items">{items.map((i) => <div key={i.id}><span>{i.quantity} × {i.product_name}{i.options_text && <small className="opt-text">↳ {i.options_text}</small>}</span><span>{money(i.line_total, lang)}</span></div>)}</div>
        <div className="kv"><span>{tr('الإجمالي', 'Total')}</span><b>{money(o.total, lang)}</b></div>
        <div className="kv"><span>{tr('الاستلام', 'Fulfillment')}</span><b>{o.fulfillment === 'delivery' ? `${tr('توصيل', 'Delivery')} – ${o.delivery_address ?? ''}` : tr('استلام من المحل', 'Pickup')}</b></div>
        {o.notes && <div className="kv"><span>{tr('ملاحظات', 'Notes')}</span><b>{o.notes}</b></div>}
        {canAct && waitingMerchant && (
          <button className="btn btn-ghost btn-sm" style={{ color: 'var(--red)', marginTop: '.5rem' }} onClick={() => setCancelOpen(true)}><Ban size={15} /> {tr('إلغاء بناءً على طلب العميل', 'Cancel at customer request')}</button>)}
        <p className="muted" style={{ fontSize: '.8rem', marginTop: '.5rem' }}>{tr('فريق المتابعة مش بيقدر يقبل أو يرفض الطلب. القبول/الرفض للتاجر فقط.', 'Support cannot accept or reject orders. Only the merchant can.')}</p>
      </div>

      <div className="card">
        <h3>{tr('ملاحظات المتابعة', 'Follow-up notes')}</h3>
        <div className="row" style={{ flexWrap: 'nowrap' }}>
          <input className="input" value={note} onChange={(ev) => setNote(ev.target.value)} placeholder={tr('اكتب ملاحظة...', 'Write a note...')} />
          <button className="btn btn-sm" disabled={!note.trim() || !!busy} onClick={() => run('note', async () => { await rpc('support_add_note', { p_order: orderId, p_note: note }); setNote(''); refresh(); })}>{tr('إضافة', 'Add')}</button>
        </div>
      </div>

      <div className="card">
        <h3>{tr('سجل النشاط الكامل', 'Full activity history')}</h3>
        <div className="timeline">{timeline.map((x, i) => <div key={i}><time>{timeOnly(x.t, lang)}</time><div><b>{x.text}</b>{x.sub && <><br /><small className="muted">{x.sub}</small></>}</div></div>)}</div>
      </div>

      <Modal open={cancelOpen} onClose={() => setCancelOpen(false)} title={tr('إلغاء بناءً على طلب العميل', 'Cancel at customer request')}
        footer={<button className="btn btn-danger" disabled={!cancelReason.trim() || !hasCancelRequest || !!busy} onClick={() => run('cancel', async () => { await rpc('support_cancel_order', { p_order: orderId, p_reason: cancelReason }); setCancelOpen(false); refresh(); }, tr('تم الإلغاء', 'Cancelled'))}>{tr('تأكيد الإلغاء', 'Confirm')}</button>}>
        {!hasCancelRequest && <div className="alert alert-warn">{tr('لازم الأول تسجل مكالمة مع العميل بنتيجة "العميل طلب الإلغاء".', 'First record a customer call with outcome "Customer requested cancellation".')}</div>}
        <label className="field"><span>{tr('السبب', 'Reason')}</span><input className="input" value={cancelReason} onChange={(ev) => setCancelReason(ev.target.value)} /></label>
      </Modal>
      <Modal open={assignOpen} onClose={() => setAssignOpen(false)} title={tr('تكليف موظف بالطلب', 'Assign employee')}>
        <div className="list">{(employees.data ?? []).filter((x) => x.is_active).map((x) => (
          <button key={x.employee_id} className="btn btn-ghost btn-block" disabled={!!busy} onClick={() => run('assign', async () => { await rpc('admin_assign_escalation', { p_order: orderId, p_employee: x.employee_id }); setAssignOpen(false); refresh(); }, tr('تم التكليف', 'Assigned'))}>{x.full_name}</button>))}</div>
      </Modal>
    </div>
  );
}
