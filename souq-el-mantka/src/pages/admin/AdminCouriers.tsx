import { useState } from 'react';
import { Bike, Phone } from 'lucide-react';
import { supabase, must, rpc } from '../../lib/supabase';
import { useLang } from '../../lib/i18n';
import { useQuery } from '../../lib/data';
import { localPhone, money, telHref } from '../../lib/format';
import { Badge, Empty, Modal, Spinner, useAction } from '../../components/ui';
import type { CourierRow } from '../control/Dispatch';

interface FoundUser { id: string; full_name: string; phone: string | null }
interface Refuser { id: string; full_name: string; phone: string | null; refusal_count: number; requires_prepayment: boolean }

export default function AdminCouriers() {
  const { tr, lang } = useLang();
  const { busy, run } = useAction();
  const list = useQuery(() => rpc<CourierRow[]>('admin_couriers_overview'), []);
  const refusers = useQuery(async () => must(await supabase.from('profiles').select('id,full_name,phone,refusal_count,requires_prepayment').gt('refusal_count', 0).order('refusal_count', { ascending: false }).limit(100)) as Refuser[], []);
  const [add, setAdd] = useState(false);
  const [phone, setPhone] = useState('');
  const [found, setFound] = useState<FoundUser | null>(null);
  const [vehicle, setVehicle] = useState('motorcycle');
  const [limit, setLimit] = useState(1000);
  const [settle, setSettle] = useState<CourierRow | null>(null);
  const [amount, setAmount] = useState('');
  const [note, setNote] = useState('');

  const find = () => run('find', async () => {
    const r = await rpc<FoundUser[]>('admin_find_user', { p_query: phone });
    if (!r.length) throw new Error(tr('مفيش حساب بالرقم ده. خلي الطيار يسجل في التطبيق الأول.', 'No account with this phone. Ask the courier to register first.'));
    setFound(r[0]);
  });
  const save = (c: { user_id: string; phone: string; vehicle: string; is_active: boolean; cash_limit: number }) =>
    run(c.user_id, async () => { await rpc('admin_upsert_courier', { p_user: c.user_id, p_phone: c.phone, p_vehicle: c.vehicle, p_active: c.is_active, p_cash_limit: c.cash_limit }); list.reload(true); }, tr('تم الحفظ', 'Saved'));
  const vehicleName = (v: string) => ({ motorcycle: tr('موتوسيكل', 'Motorcycle'), bicycle: tr('عجلة', 'Bicycle'), car: tr('عربية', 'Car'), tuktuk: tr('توكتوك', 'Tuk-tuk') }[v] ?? v);

  return (
    <div>
      <div className="alert alert-info">{tr(
        'الطيار بيسجل حساب عادي من التطبيق، وبعدين تضيفه هنا برقم موبايله. بيستلم الأوردر من المحل ويدفع تمنه، ويحصّل من العميل. "الرصيد" = الفلوس اللي معاه وعليه يسلمها للمنصة بعد خصم أجرته.',
        'Couriers register a normal account, then you add them here by phone. They pay the shop at pickup and collect from the customer. "Balance" = cash they owe the platform after their fee.')}</div>
      <button className="btn" style={{ marginBottom: '1rem' }} onClick={() => { setAdd(true); setFound(null); setPhone(''); }}><Bike size={17} /> {tr('+ إضافة طيار', '+ Add courier')}</button>

      {list.loading ? <Spinner /> : !list.data?.length ? <Empty icon={<Bike size={32} />} title={tr('مفيش طيارين لسه', 'No couriers yet')} /> : (
        <div className="list">{list.data.map((c) => (
          <div key={c.user_id} className="card" style={{ marginTop: 0, opacity: c.is_active ? 1 : .6 }}>
            <div className="row-between">
              <div><b>{c.full_name}</b> {c.is_active ? (c.is_available ? <Badge tone="ok">{tr('متاح', 'Available')}</Badge> : <Badge tone="muted">{tr('مش متاح', 'Offline')}</Badge>) : <Badge tone="danger">{tr('موقوف', 'Disabled')}</Badge>}<br />
                <small className="muted"><a href={telHref(c.phone)} className="ltr">{localPhone(c.phone)}</a> • {vehicleName(c.vehicle)}</small></div>
              <a className="icon-btn" href={telHref(c.phone)}><Phone size={17} /></a>
            </div>
            <div className="grid-3" style={{ margin: '.6rem 0', gap: '.4rem' }}>
              <div><small className="muted">{tr('النهارده', 'Today')}</small><br /><b>{c.delivered_today} • {money(c.ledger.today_earnings, lang)}</b></div>
              <div><small className="muted">{tr('إجمالي التوصيلات', 'Delivered')}</small><br /><b>{c.ledger.total_delivered}</b></div>
              <div><small className="muted">{tr('الرصيد عليه', 'Owes platform')}</small><br /><b style={{ color: c.ledger.balance > 0 ? 'var(--red)' : 'var(--green)' }}>{money(c.ledger.balance, lang)}</b></div>
            </div>
            {c.ledger.balance > c.cash_limit && <div className="alert alert-danger" style={{ margin: '0 0 .5rem' }}>{tr('معاه فلوس أكتر من الحد المسموح — لازم يسلّم', 'Over the cash limit — collect from them')}</div>}
            <div className="row">
              <button className="btn btn-soft btn-sm" onClick={() => { setSettle(c); setAmount(String(Math.max(0, c.ledger.balance))); setNote(''); }}>{tr('تسجيل تسليم فلوس', 'Record settlement')}</button>
              <button className="btn btn-ghost btn-sm" disabled={!!busy} onClick={() => save({ ...c, is_active: !c.is_active })}>{c.is_active ? tr('إيقاف', 'Disable') : tr('تفعيل', 'Enable')}</button>
            </div>
          </div>))}</div>
      )}

      <h3 style={{ marginTop: '1.5rem' }}>{tr('عملاء رفضوا استلام أوردرات', 'Customers who refused orders')}</h3>
      {refusers.loading ? <Spinner /> : !refusers.data?.length ? <p className="muted">{tr('مفيش', 'None')}</p> : (
        <div className="list">{refusers.data.map((u) => (
          <div key={u.id} className="row-between card" style={{ marginTop: 0 }}>
            <div><b>{u.full_name || '—'}</b> <small className="ltr muted">{localPhone(u.phone)}</small><br />
              <small>{tr(`رفض ${u.refusal_count} مرة`, `Refused ${u.refusal_count}×`)} {u.requires_prepayment && <Badge tone="danger">{tr('لازم يدفع مقدماً', 'Must prepay')}</Badge>}</small></div>
            <button className="btn btn-ghost btn-sm" disabled={!!busy} onClick={() => confirm(tr('تصفير الرفض والسماح له بالدفع عند الاستلام؟', 'Reset and allow cash on delivery?')) && run(u.id, async () => { await rpc('admin_reset_prepayment', { p_user: u.id }); refusers.reload(true); }, tr('تم', 'Done'))}>{tr('تصفير', 'Reset')}</button>
          </div>))}</div>
      )}

      <Modal open={add} onClose={() => setAdd(false)} title={tr('إضافة طيار', 'Add courier')}>
        {!found ? (
          <form onSubmit={(e) => { e.preventDefault(); find(); }}>
            <label className="field"><span>{tr('رقم موبايل الطيار (المسجل بيه في التطبيق)', "Courier's registered phone")}</span><input className="input" dir="ltr" inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} /></label>
            <button className="btn btn-block" disabled={!phone || !!busy}>{tr('بحث', 'Find')}</button>
          </form>
        ) : (
          <div>
            <p><b>{found.full_name}</b> <span className="ltr muted">{localPhone(found.phone)}</span></p>
            <label className="field"><span>{tr('وسيلة التوصيل', 'Vehicle')}</span>
              <select className="input" value={vehicle} onChange={(e) => setVehicle(e.target.value)}>{['motorcycle', 'bicycle', 'tuktuk', 'car'].map((v) => <option key={v} value={v}>{vehicleName(v)}</option>)}</select></label>
            <label className="field"><span>{tr('أقصى فلوس ممكن تبقى معاه (ج.م)', 'Cash limit (EGP)')}</span><input className="input" type="number" value={limit} onChange={(e) => setLimit(Number(e.target.value))} /></label>
            <button className="btn btn-block" disabled={!!busy} onClick={() => run('add', async () => { await rpc('admin_upsert_courier', { p_user: found.id, p_phone: found.phone ?? phone, p_vehicle: vehicle, p_active: true, p_cash_limit: limit }); setAdd(false); list.reload(true); }, tr('اتضاف الطيار', 'Courier added'))}>{tr('إضافة كطيار', 'Add as courier')}</button>
          </div>
        )}
      </Modal>

      <Modal open={!!settle} onClose={() => setSettle(null)} title={`${tr('تسليم فلوس', 'Settlement')} — ${settle?.full_name ?? ''}`}>
        <p className="muted">{tr('اكتب المبلغ اللي الطيار سلّمه للمنصة. لو المنصة هي اللي دفعتله (أجرته أكتر من اللي معاه) اكتبه بالسالب.', 'Amount the courier handed over. If the platform paid the courier, enter a negative amount.')}</p>
        <label className="field"><span>{tr('المبلغ (ج.م)', 'Amount (EGP)')}</span><input className="input" type="number" value={amount} onChange={(e) => setAmount(e.target.value)} /></label>
        <label className="field"><span>{tr('ملاحظة', 'Note')}</span><input className="input" value={note} onChange={(e) => setNote(e.target.value)} /></label>
        <button className="btn btn-block" disabled={!Number(amount) || !!busy} onClick={() => run('st', async () => { await rpc('admin_record_courier_settlement', { p_courier: settle!.user_id, p_amount: Number(amount), p_note: note }); setSettle(null); list.reload(true); }, tr('اتسجل', 'Recorded'))}>{tr('تسجيل', 'Record')}</button>
      </Modal>
    </div>
  );
}
