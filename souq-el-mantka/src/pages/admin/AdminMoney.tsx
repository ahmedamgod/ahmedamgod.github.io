import { useMemo, useState } from 'react';
import { Plus, Pencil } from 'lucide-react';
import { supabase, must, rpc } from '../../lib/supabase';
import { useLang } from '../../lib/i18n';
import { useQuery } from '../../lib/data';
import { dateTime, money } from '../../lib/format';
import { Badge, Empty, Modal, Spinner, Tabs, useAction } from '../../components/ui';
import type { Plan } from '../merchant/Subscription';

const METHODS = ['cash', 'bank_transfer', 'instapay', 'vodafone_cash'] as const;
export function MethodSelect({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const { tr } = useLang();
  const label: Record<string, string> = { cash: tr('كاش', 'Cash'), bank_transfer: tr('تحويل بنكي', 'Bank transfer'), instapay: 'InstaPay', vodafone_cash: tr('فودافون كاش', 'Vodafone Cash') };
  return <select className="input" value={value} onChange={(e) => onChange(e.target.value)}>{METHODS.map((m) => <option key={m} value={m}>{label[m]}</option>)}</select>;
}

export default function AdminMoney({ onChange }: { onChange: () => void }) {
  const { tr, lang, pick } = useLang();
  const [tab, setTab] = useState<'subs' | 'commissions' | 'payments' | 'plans'>('subs');
  const { busy, run } = useAction();
  const [activate, setActivate] = useState<{ id: string; method: string; ref: string } | null>(null);
  const [settle, setSettle] = useState<{ shop_id: string; name: string; amount: number; method: string; ref: string } | null>(null);
  const [pay, setPay] = useState<{ kind: string; shop_id: string; amount: string; method: string; ref: string; notes: string } | null>(null);
  const [plan, setPlan] = useState<Partial<Plan> & { f_ar?: string; f_en?: string } | null>(null);

  const subs = useQuery(async () => must(await supabase.from('subscriptions').select('*, subscription_plans(*), shops(name)').order('created_at', { ascending: false }).limit(200)) as any[], []);
  const comm = useQuery(async () => must(await supabase.from('commissions').select('shop_id, amount, status, shops(name)').eq('status', 'due')) as any[], []);
  const pays = useQuery(async () => must(await supabase.from('payments').select('*, shops(name)').order('created_at', { ascending: false }).limit(200)) as any[], []);
  const plans = useQuery(async () => must(await supabase.from('subscription_plans').select('*').order('sort_order')) as Plan[], []);
  const shops = useQuery(async () => must(await supabase.from('shops').select('id,name').eq('status', 'approved').order('name')) as { id: string; name: string }[], []);
  const dueByShop = useMemo(() => {
    const m = new Map<string, { shop_id: string; name: string; amount: number; count: number }>();
    (comm.data ?? []).forEach((c) => { const x = m.get(c.shop_id) ?? { shop_id: c.shop_id, name: c.shops?.name, amount: 0, count: 0 }; x.amount += Number(c.amount); x.count++; m.set(c.shop_id, x); });
    return [...m.values()].sort((a, b) => b.amount - a.amount);
  }, [comm.data]);
  const reloadAll = () => { subs.reload(true); comm.reload(true); pays.reload(true); plans.reload(true); onChange(); };

  return (
    <div>
      <div className="alert alert-info">{tr('مفيش بوابة دفع إلكتروني متوصلة حالياً: كل المبالغ بتتحصل يدوياً وتتسجل هنا. المنصة مش بتخصم أي فلوس أوتوماتيك من التجار أو العملاء.', 'No online payment gateway is connected: all amounts are collected manually and recorded here. Nothing is charged automatically.')}</div>
      <Tabs value={tab} onChange={setTab} items={[
        { id: 'subs', label: tr('الاشتراكات', 'Subscriptions'), count: (subs.data ?? []).filter((s) => s.status === 'pending_payment').length },
        { id: 'commissions', label: tr('العمولات المستحقة', 'Commissions due'), count: dueByShop.length },
        { id: 'payments', label: tr('المدفوعات', 'Payments') }, { id: 'plans', label: tr('الباقات والأسعار', 'Plans & pricing') }]} />

      {tab === 'subs' && (subs.loading ? <Spinner /> : !subs.data?.length ? <Empty title={tr('مفيش اشتراكات', 'No subscriptions')} /> : <div className="table-wrap"><table className="table">
        <thead><tr><th>{tr('المحل', 'Shop')}</th><th>{tr('الباقة', 'Plan')}</th><th>{tr('المدة', 'Months')}</th><th>{tr('المبلغ', 'Amount')}</th><th>{tr('الحالة', 'Status')}</th><th>{tr('ينتهي', 'Ends')}</th><th></th></tr></thead>
        <tbody>{subs.data.map((s) => <tr key={s.id} className={s.status === 'pending_payment' ? 'hl' : ''}><td>{s.shops?.name}</td><td>{pick(s.subscription_plans)}</td><td>{s.months}</td><td>{money(s.price, lang)}</td>
          <td><Badge tone={s.status === 'active' ? 'ok' : s.status === 'pending_payment' ? 'warn' : 'muted'}>{s.status}</Badge></td><td>{s.ends_at ? dateTime(s.ends_at, lang) : '—'}</td>
          <td>{s.status === 'pending_payment' && <button className="btn btn-sm" onClick={() => setActivate({ id: s.id, method: 'cash', ref: '' })}>{tr('استلمت المبلغ – فعّل', 'Paid – activate')}</button>}</td></tr>)}</tbody></table></div>)}

      {tab === 'commissions' && (<>
        {!dueByShop.length ? <Empty title={tr('مفيش عمولات مستحقة', 'No commissions due')} /> : <div className="table-wrap"><table className="table">
          <thead><tr><th>{tr('المحل', 'Shop')}</th><th>{tr('عدد الطلبات', 'Orders')}</th><th>{tr('المستحق', 'Due')}</th><th></th></tr></thead>
          <tbody>{dueByShop.map((d) => <tr key={d.shop_id}><td>{d.name}</td><td>{d.count}</td><td><b>{money(d.amount, lang)}</b></td>
            <td><button className="btn btn-sm" onClick={() => setSettle({ ...d, method: 'cash', ref: '' })}>{tr('تسجيل التحصيل', 'Record collection')}</button></td></tr>)}</tbody></table></div>}
      </>)}

      {tab === 'payments' && (<>
        <button className="btn" style={{ marginBottom: '1rem' }} onClick={() => setPay({ kind: 'advertisement', shop_id: shops.data?.[0]?.id ?? '', amount: '', method: 'cash', ref: '', notes: '' })}><Plus size={16} /> {tr('تسجيل مبلغ إعلان/تمييز', 'Record ad/featured payment')}</button>
        {!pays.data?.length ? <Empty title={tr('مفيش مدفوعات', 'No payments')} /> : <div className="table-wrap"><table className="table">
          <thead><tr><th>{tr('التاريخ', 'Date')}</th><th>{tr('النوع', 'Kind')}</th><th>{tr('المحل', 'Shop')}</th><th>{tr('المبلغ', 'Amount')}</th><th>{tr('الطريقة', 'Method')}</th><th>{tr('مرجع', 'Reference')}</th></tr></thead>
          <tbody>{pays.data.map((p) => <tr key={p.id}><td>{dateTime(p.created_at, lang)}</td><td>{p.kind}</td><td>{p.shops?.name}</td><td>{money(p.amount, lang)}</td><td>{p.method}</td><td>{p.reference}</td></tr>)}</tbody></table></div>}
      </>)}

      {tab === 'plans' && (<>
        <button className="btn" style={{ marginBottom: '1rem' }} onClick={() => setPlan({ is_active: true, price_monthly: 0, sort_order: (plans.data?.length ?? 0) + 1, f_ar: '', f_en: '' })}><Plus size={16} /> {tr('باقة جديدة', 'New plan')}</button>
        <div className="grid-3">{(plans.data ?? []).map((p) => <div className="card" key={p.id} style={{ marginTop: 0 }}>
          <div className="row-between"><h3>{pick(p)}</h3><button className="icon-btn" onClick={() => setPlan({ ...p, f_ar: p.features_ar.join('\n'), f_en: p.features_en.join('\n') })}><Pencil size={16} /></button></div>
          <div className="stat-value">{money(p.price_monthly, lang)}</div><small className="muted">{p.max_products ? tr(`حتى ${p.max_products} منتج`, `Up to ${p.max_products} products`) : tr('منتجات بلا حدود', 'Unlimited')}</small>
          {!p.is_active && <Badge>{tr('غير مفعلة', 'Inactive')}</Badge>}</div>)}</div>
      </>)}

      {activate && <Modal open onClose={() => setActivate(null)} title={tr('تفعيل الاشتراك بعد استلام المبلغ', 'Activate after payment received')}
        footer={<button className="btn" disabled={!!busy} onClick={() => run('a', async () => { await rpc('admin_activate_subscription', { p_subscription: activate.id, p_method: activate.method, p_reference: activate.ref }); setActivate(null); reloadAll(); }, tr('تم التفعيل', 'Activated'))}>{tr('تأكيد', 'Confirm')}</button>}>
        <label className="field"><span>{tr('طريقة الدفع', 'Method')}</span><MethodSelect value={activate.method} onChange={(method) => setActivate({ ...activate, method })} /></label>
        <label className="field"><span>{tr('رقم إيصال / مرجع', 'Receipt / reference')}</span><input className="input" value={activate.ref} onChange={(e) => setActivate({ ...activate, ref: e.target.value })} /></label>
      </Modal>}
      {settle && <Modal open onClose={() => setSettle(null)} title={`${tr('تحصيل عمولات', 'Collect commissions')} – ${settle.name}`}
        footer={<button className="btn" disabled={!!busy} onClick={() => run('s', async () => { await rpc('admin_settle_commissions', { p_shop: settle.shop_id, p_method: settle.method, p_reference: settle.ref }); setSettle(null); reloadAll(); }, tr('تم التسجيل', 'Recorded'))}>{tr(`تأكيد استلام ${money(settle.amount, lang)}`, `Confirm ${money(settle.amount, lang)} received`)}</button>}>
        <label className="field"><span>{tr('طريقة الدفع', 'Method')}</span><MethodSelect value={settle.method} onChange={(method) => setSettle({ ...settle, method })} /></label>
        <label className="field"><span>{tr('مرجع', 'Reference')}</span><input className="input" value={settle.ref} onChange={(e) => setSettle({ ...settle, ref: e.target.value })} /></label>
      </Modal>}
      {pay && <Modal open onClose={() => setPay(null)} title={tr('تسجيل مبلغ محصل', 'Record collected payment')}
        footer={<button className="btn" disabled={!!busy || !Number(pay.amount)} onClick={() => run('p', async () => { await rpc('admin_record_payment', { p_kind: pay.kind, p_shop: pay.shop_id, p_amount: Number(pay.amount), p_method: pay.method, p_reference: pay.ref, p_notes: pay.notes }); setPay(null); reloadAll(); }, tr('تم', 'Done'))}>{tr('حفظ', 'Save')}</button>}>
        <div className="grid-2">
          <label className="field"><span>{tr('النوع', 'Kind')}</span><select className="input" value={pay.kind} onChange={(e) => setPay({ ...pay, kind: e.target.value })}><option value="advertisement">{tr('إعلان', 'Advertisement')}</option><option value="featured">{tr('تمييز محل', 'Featured shop')}</option></select></label>
          <label className="field"><span>{tr('المحل', 'Shop')}</span><select className="input" value={pay.shop_id} onChange={(e) => setPay({ ...pay, shop_id: e.target.value })}>{(shops.data ?? []).map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
          <label className="field"><span>{tr('المبلغ', 'Amount')}</span><input className="input" type="number" min="0" value={pay.amount} onChange={(e) => setPay({ ...pay, amount: e.target.value })} /></label>
          <label className="field"><span>{tr('الطريقة', 'Method')}</span><MethodSelect value={pay.method} onChange={(method) => setPay({ ...pay, method })} /></label>
        </div>
        <label className="field"><span>{tr('مرجع', 'Reference')}</span><input className="input" value={pay.ref} onChange={(e) => setPay({ ...pay, ref: e.target.value })} /></label>
        <label className="field"><span>{tr('ملاحظات', 'Notes')}</span><input className="input" value={pay.notes} onChange={(e) => setPay({ ...pay, notes: e.target.value })} /></label>
      </Modal>}
      {plan && <Modal open onClose={() => setPlan(null)} title={tr('باقة اشتراك', 'Subscription plan')} wide
        footer={<button className="btn" disabled={!!busy || !plan.code || !plan.name_ar} onClick={() => run('pl', async () => {
          const row = { code: plan.code, name_ar: plan.name_ar, name_en: plan.name_en ?? plan.name_ar, price_monthly: Number(plan.price_monthly ?? 0), max_products: plan.max_products ? Number(plan.max_products) : null,
            featured_included: !!plan.featured_included, is_active: plan.is_active ?? true, sort_order: Number(plan.sort_order ?? 0),
            features_ar: (plan.f_ar ?? '').split('\n').map((x) => x.trim()).filter(Boolean), features_en: (plan.f_en ?? '').split('\n').map((x) => x.trim()).filter(Boolean) };
          if (plan.id) must(await supabase.from('subscription_plans').update(row).eq('id', plan.id)); else must(await supabase.from('subscription_plans').insert(row));
          setPlan(null); plans.reload(true);
        }, tr('تم الحفظ', 'Saved'))}>{tr('حفظ', 'Save')}</button>}>
        <div className="grid-3">
          <label className="field"><span>code</span><input className="input" dir="ltr" value={plan.code ?? ''} onChange={(e) => setPlan({ ...plan, code: e.target.value.toLowerCase() })} disabled={!!plan.id} /></label>
          <label className="field"><span>{tr('الاسم عربي', 'Name AR')}</span><input className="input" value={plan.name_ar ?? ''} onChange={(e) => setPlan({ ...plan, name_ar: e.target.value })} /></label>
          <label className="field"><span>{tr('الاسم إنجليزي', 'Name EN')}</span><input className="input" value={plan.name_en ?? ''} onChange={(e) => setPlan({ ...plan, name_en: e.target.value })} /></label>
          <label className="field"><span>{tr('السعر الشهري', 'Monthly price')}</span><input className="input" type="number" min="0" value={plan.price_monthly ?? 0} onChange={(e) => setPlan({ ...plan, price_monthly: Number(e.target.value) })} /></label>
          <label className="field"><span>{tr('أقصى عدد منتجات (فاضي = بلا حدود)', 'Max products (empty = unlimited)')}</span><input className="input" type="number" min="1" value={plan.max_products ?? ''} onChange={(e) => setPlan({ ...plan, max_products: e.target.value ? Number(e.target.value) : null })} /></label>
          <label className="field"><span>{tr('الترتيب', 'Order')}</span><input className="input" type="number" value={plan.sort_order ?? 0} onChange={(e) => setPlan({ ...plan, sort_order: Number(e.target.value) })} /></label>
        </div>
        <div className="grid-2">
          <label className="field"><span>{tr('المميزات بالعربي (سطر لكل ميزة)', 'Features AR (one per line)')}</span><textarea className="input" value={plan.f_ar} onChange={(e) => setPlan({ ...plan, f_ar: e.target.value })} /></label>
          <label className="field"><span>{tr('المميزات بالإنجليزي', 'Features EN')}</span><textarea className="input" value={plan.f_en} onChange={(e) => setPlan({ ...plan, f_en: e.target.value })} /></label>
        </div>
        <label className="check"><input type="checkbox" checked={!!plan.featured_included} onChange={(e) => setPlan({ ...plan, featured_included: e.target.checked })} />{tr('تشمل ظهور مميز', 'Includes featured placement')}</label>
        <label className="check"><input type="checkbox" checked={plan.is_active ?? true} onChange={(e) => setPlan({ ...plan, is_active: e.target.checked })} />{tr('مفعلة', 'Active')}</label>
      </Modal>}
    </div>
  );
}
