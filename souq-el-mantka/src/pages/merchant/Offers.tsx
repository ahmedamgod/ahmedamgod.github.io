import { useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { supabase, must } from '../../lib/supabase';
import { useLang } from '../../lib/i18n';
import { useQuery } from '../../lib/data';
import { dateTime, money } from '../../lib/format';
import { Badge, Empty, Modal, useAction } from '../../components/ui';
import { useMerchant } from './MerchantApp';

export interface Coupon { id: string; code: string; title: string | null; discount_type: 'percent' | 'fixed'; value: number; min_order: number;
  max_discount: number | null; ends_at: string | null; usage_limit: number | null; used_count: number; per_customer_limit: number; is_active: boolean; shop_id: string | null }
export const blankCoupon = { code: '', title: '', discount_type: 'percent' as 'percent' | 'fixed', value: '10', min_order: '0', max_discount: '', ends_at: '', usage_limit: '', per_customer_limit: '1' };

export function CouponForm({ value, onChange }: { value: typeof blankCoupon; onChange: (v: typeof blankCoupon) => void }) {
  const { tr } = useLang();
  const v = value; const set = (p: Partial<typeof v>) => onChange({ ...v, ...p });
  return (<>
    <div className="grid-2 stack-sm">
      <label className="field"><span>{tr('الكود (حروف إنجليزي كابيتال وأرقام)', 'Code (A-Z, 0-9)')}</span><input className="input" dir="ltr" value={v.code} onChange={(e) => set({ code: e.target.value.toUpperCase().replace(/[^A-Z0-9_-]/g, '') })} maxLength={20} /></label>
      <label className="field"><span>{tr('عنوان العرض', 'Offer title')}</span><input className="input" value={v.title} onChange={(e) => set({ title: e.target.value })} /></label>
      <label className="field"><span>{tr('نوع الخصم', 'Type')}</span><select className="input" value={v.discount_type} onChange={(e) => set({ discount_type: e.target.value as 'percent' })}>
        <option value="percent">{tr('نسبة %', 'Percent %')}</option><option value="fixed">{tr('مبلغ ثابت', 'Fixed amount')}</option></select></label>
      <label className="field"><span>{tr('القيمة', 'Value')}</span><input className="input" type="number" min="1" value={v.value} onChange={(e) => set({ value: e.target.value })} /></label>
      <label className="field"><span>{tr('الحد الأدنى للطلب', 'Min order')}</span><input className="input" type="number" min="0" value={v.min_order} onChange={(e) => set({ min_order: e.target.value })} /></label>
      <label className="field"><span>{tr('أقصى خصم (اختياري)', 'Max discount (optional)')}</span><input className="input" type="number" min="0" value={v.max_discount} onChange={(e) => set({ max_discount: e.target.value })} /></label>
      <label className="field"><span>{tr('ينتهي في (اختياري)', 'Ends at (optional)')}</span><input className="input" type="datetime-local" value={v.ends_at} onChange={(e) => set({ ends_at: e.target.value })} /></label>
      <label className="field"><span>{tr('عدد مرات الاستخدام الكلي (اختياري)', 'Total uses (optional)')}</span><input className="input" type="number" min="1" value={v.usage_limit} onChange={(e) => set({ usage_limit: e.target.value })} /></label>
      <label className="field"><span>{tr('مرات لكل عميل', 'Uses per customer')}</span><input className="input" type="number" min="1" value={v.per_customer_limit} onChange={(e) => set({ per_customer_limit: e.target.value })} /></label>
    </div>
  </>);
}
export const couponRow = (v: typeof blankCoupon, shopId: string | null, uid?: string) => ({
  code: v.code, title: v.title || null, discount_type: v.discount_type, value: Number(v.value), min_order: Number(v.min_order || 0),
  max_discount: v.max_discount ? Number(v.max_discount) : null, ends_at: v.ends_at ? new Date(v.ends_at).toISOString() : null,
  usage_limit: v.usage_limit ? Number(v.usage_limit) : null, per_customer_limit: Number(v.per_customer_limit || 1), shop_id: shopId, created_by: uid,
});

export function CouponTable({ rows, onToggle, onDelete }: { rows: Coupon[]; onToggle: (c: Coupon) => void; onDelete: (c: Coupon) => void }) {
  const { tr, lang } = useLang();
  return (
    <div className="table-wrap"><table className="table">
      <thead><tr><th>{tr('الكود', 'Code')}</th><th>{tr('الخصم', 'Discount')}</th><th>{tr('الحد الأدنى', 'Min')}</th><th>{tr('الاستخدام', 'Used')}</th><th>{tr('ينتهي', 'Ends')}</th><th>{tr('فعال', 'Active')}</th><th></th></tr></thead>
      <tbody>{rows.map((c) => (
        <tr key={c.id}><td><b className="ltr">{c.code}</b><br /><small className="muted">{c.title}</small></td>
          <td>{c.discount_type === 'percent' ? `${c.value}%` : money(c.value, lang)}</td><td>{money(c.min_order, lang)}</td>
          <td>{c.used_count}{c.usage_limit ? ` / ${c.usage_limit}` : ''}</td><td>{c.ends_at ? dateTime(c.ends_at, lang) : '—'}</td>
          <td><input type="checkbox" checked={c.is_active} onChange={() => onToggle(c)} /></td>
          <td><button className="icon-btn" style={{ color: 'var(--red)' }} onClick={() => onDelete(c)}><Trash2 size={16} /></button></td></tr>))}</tbody>
    </table></div>
  );
}

export default function Offers() {
  const { tr, lang } = useLang();
  const { shop } = useMerchant();
  const [form, setForm] = useState<typeof blankCoupon | null>(null);
  const { busy, run } = useAction();
  const coupons = useQuery(async () => must(await supabase.from('coupons').select('*').eq('shop_id', shop.id).order('created_at', { ascending: false })) as Coupon[], [shop.id]);
  const sale = useQuery(async () => must(await supabase.from('products').select('id,name,price,compare_at_price').eq('shop_id', shop.id).eq('is_deleted', false).not('compare_at_price', 'is', null)) as { id: string; name: string; price: number; compare_at_price: number }[], [shop.id]);

  async function save() {
    const ok = await run('save', async () => { must(await supabase.from('coupons').insert(couponRow(form!, shop.id))); }, tr('تم إنشاء الكوبون', 'Coupon created'));
    if (ok) { setForm(null); coupons.reload(true); }
  }
  return (
    <div>
      <div className="card" style={{ marginTop: 0 }}>
        <div className="card-title"><h3>{tr('كوبونات الخصم', 'Discount coupons')}</h3><button className="btn btn-sm" onClick={() => setForm({ ...blankCoupon })}><Plus size={16} /> {tr('كوبون جديد', 'New coupon')}</button></div>
        {!coupons.data?.length ? <Empty title={tr('مفيش كوبونات', 'No coupons')} hint={tr('اعمل كود خصم وشاركه مع عملائك', 'Create a code and share it with customers')} /> :
          <CouponTable rows={coupons.data} onToggle={(c) => run(c.id, async () => { must(await supabase.from('coupons').update({ is_active: !c.is_active }).eq('id', c.id)); coupons.reload(true); })}
            onDelete={(c) => confirm(tr('حذف الكوبون؟', 'Delete coupon?')) && run(c.id, async () => { must(await supabase.from('coupons').delete().eq('id', c.id)); coupons.reload(true); })} />}
      </div>
      <div className="card">
        <h3>{tr('منتجات عليها عرض (سعر قبل/بعد)', 'Products on sale')}</h3>
        <p className="muted">{tr('علشان تعمل عرض على منتج، حط "السعر قبل الخصم" من صفحة المنتجات.', 'Set "price before discount" on a product to show it on sale.')}</p>
        {(sale.data ?? []).map((p) => <div className="kv" key={p.id}><span>{p.name}</span><span><b>{money(p.price, lang)}</b> <del className="muted">{money(p.compare_at_price, lang)}</del> <Badge tone="warn">-{Math.round(100 - (p.price / p.compare_at_price) * 100)}%</Badge></span></div>)}
      </div>
      {form && <Modal open onClose={() => setForm(null)} title={tr('كوبون جديد', 'New coupon')} wide
        footer={<button className="btn" disabled={busy === 'save' || form.code.length < 3} onClick={save}>{tr('حفظ', 'Save')}</button>}>
        <CouponForm value={form} onChange={setForm} /></Modal>}
    </div>
  );
}
