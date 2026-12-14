import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { setActAs } from '../../lib/actAs';
import { supabase, must, rpc } from '../../lib/supabase';
import { Trash2, Store } from 'lucide-react';
import { useLang } from '../../lib/i18n';
import { useCategories, useQuery } from '../../lib/data';
import { dateTime, localPhone, telHref } from '../../lib/format';
import type { Approval, Shop } from '../../lib/types';
import { Badge, Empty, Modal, Spinner, Tabs, useAction } from '../../components/ui';

type Row = Shop & { merchants: { owner_name: string; phone: string; commercial_register: string | null; tax_card: string | null } };

export default function AdminShops({ onChange }: { onChange: () => void }) {
  const { tr, lang, pick } = useLang();
  const nav = useNavigate();
  const cats = useCategories() ?? [];
  const [tab, setTab] = useState<Approval | 'all'>('pending');
  const [q, setQ] = useState('');
  const [reasonFor, setReasonFor] = useState<{ shop: Row; status: Approval } | null>(null);
  const [reason, setReason] = useState('');
  const [money, setMoney] = useState<{ shop: Row; rate: string; featured: boolean; until: string } | null>(null);
  const { busy, run } = useAction();
  const [del, setDel] = useState<Row | null>(null);
  const [delName, setDelName] = useState('');
  const [delBlocked, setDelBlocked] = useState(false);
  const list = useQuery(async () => {
    let qb = supabase.from('shops').select('*, merchants(owner_name,phone,commercial_register,tax_card)').order('created_at', { ascending: false }).limit(300);
    if (tab !== 'all') qb = qb.eq('status', tab);
    return must(await qb) as Row[];
  }, [tab]);
  const rows = (list.data ?? []).filter((s) => !q || s.name.includes(q) || s.phone.includes(q) || s.merchants?.owner_name.includes(q));

  const setStatus = (shop: Row, status: Approval, r?: string) => run(shop.id + status, async () => {
    await rpc('admin_set_shop_status', { p_shop: shop.id, p_status: status, p_reason: r ?? null });
    setReasonFor(null); setReason(''); list.reload(true); onChange();
  }, tr('تم التحديث', 'Updated'));

  return (
    <div>
      <a className="btn btn-soft btn-sm" style={{ marginBottom: '.8rem' }} href={`${import.meta.env.BASE_URL}merchant-form.html`} target="_blank" rel="noopener">📄 {tr('استمارة تسجيل المحلات (طباعة / واتساب)', 'Printable shop registration form')}</a>{' '}
      <a className="btn btn-soft btn-sm" style={{ marginBottom: '.8rem' }} href={`${import.meta.env.BASE_URL}forms/restaurant-onboarding.pdf`} target="_blank" rel="noopener">🍽️ {tr('ملف تسجيل مطعم كامل (PDF)', 'Restaurant onboarding file (PDF)')}</a>
      <Tabs value={tab} onChange={setTab} items={[
        { id: 'pending', label: tr('في انتظار الموافقة', 'Pending') }, { id: 'approved', label: tr('نشطة', 'Approved') },
        { id: 'suspended', label: tr('موقوفة', 'Suspended') }, { id: 'rejected', label: tr('مرفوضة', 'Rejected') }, { id: 'all', label: tr('الكل', 'All') }]} />
      <input className="input" style={{ maxWidth: 340, marginBottom: '.8rem' }} placeholder={tr('بحث بالاسم أو الرقم', 'Search name or phone')} value={q} onChange={(e) => setQ(e.target.value)} />
      {list.loading ? <Spinner /> : !rows.length ? <Empty title={tr('مفيش محلات', 'No shops')} /> : (
        <div className="admin-cards">{rows.map((s) => (
          <div key={s.id} className="card admin-card">
            <div className="row" style={{ flexWrap: 'nowrap', alignItems: 'flex-start' }}>
              <div className="shop-logo" style={{ width: 56, height: 56, borderRadius: 14 }}>{s.logo_url ? <img src={s.logo_url} alt="" /> : <Store size={24} />}</div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div className="row-between" style={{ flexWrap: 'nowrap' }}>
                  <b style={{ fontSize: '1.05rem' }}>{s.name}</b>
                  <Badge tone={s.status === 'approved' ? 'ok' : s.status === 'pending' ? 'warn' : 'danger'}>
                    {{ approved: tr('نشط', 'Active'), pending: tr('في انتظار الموافقة', 'Pending'), suspended: tr('موقوف', 'Suspended'), rejected: tr('مرفوض', 'Rejected') }[s.status]}</Badge>
                </div>
                <small className="muted">{pick(cats.find((c) => c.id === s.category_id))}{s.is_featured && ' • ★ ' + tr('مميز', 'Featured')}{s.rating_count > 0 && ` • ⭐ ${s.rating_avg}`}{s.delivery_mode === 'platform' && ' • 🛵 ' + tr('دليفري المنصة', 'Platform delivery')}</small>
              </div>
            </div>
            <div className="admin-card-info">
              <div>👤 {s.merchants?.owner_name} — <a href={telHref(s.merchants?.phone ?? s.phone)} className="ltr">{localPhone(s.merchants?.phone)}</a></div>
              <div>📞 {tr('الطلبات', 'Orders')}: <a href={telHref(s.phone)} className="ltr">{localPhone(s.phone)}</a></div>
              <div>📍 {s.address}</div>
              {s.merchants?.commercial_register && <div>🧾 {tr('سجل تجاري', 'CR')}: {s.merchants.commercial_register}</div>}
              <div className="muted">🗓️ {tr('اتسجل', 'Registered')} {dateTime(s.created_at, lang)}</div>
              {s.status_reason && <div className="muted">💬 {s.status_reason}</div>}
            </div>
            <div className="admin-actions">
              {s.status === 'pending' && <button className="btn btn-sm" disabled={!!busy} onClick={() => setStatus(s, 'approved')}>✅ {tr('موافقة', 'Approve')}</button>}
              {s.status === 'pending' && <button className="btn btn-sm btn-ghost" onClick={() => setReasonFor({ shop: s, status: 'rejected' })}>{tr('رفض', 'Reject')}</button>}
              {(s.status === 'suspended' || s.status === 'rejected') && <button className="btn btn-sm" disabled={!!busy} onClick={() => setStatus(s, 'approved')}>↩️ {tr('إعادة تفعيل', 'Reactivate')}</button>}
              {s.status === 'approved' && <button className="btn btn-sm btn-ghost" onClick={() => setReasonFor({ shop: s, status: 'suspended' })}>⏸️ {tr('إيقاف', 'Suspend')}</button>}
              {s.status === 'approved' && <button className="btn btn-sm btn-soft" onClick={() => setMoney({ shop: s, rate: s.commission_rate != null ? String(Number(s.commission_rate) * 100) : '', featured: s.is_featured, until: s.featured_until ? s.featured_until.slice(0, 10) : '' })}>💰 {tr('العمولة والتمييز', 'Commission & featuring')}</button>}
              <button className={`btn btn-sm ${s.delivery_mode === 'platform' ? 'btn-orange' : 'btn-ghost'}`} disabled={!!busy}
                onClick={() => { const to = s.delivery_mode === 'platform' ? 'self' : 'platform'; if (confirm(to === 'platform' ? tr('التوصيل لهذا المحل هيبقى عن طريق طيارين سوق المنطقة؟', 'Switch this shop to platform couriers?') : tr('المحل يرجع يوصّل بنفسه؟', 'Shop delivers by itself again?'))) run('dm' + s.id, async () => { await rpc('admin_set_delivery_mode', { p_shop: s.id, p_mode: to }); list.reload(true); }, tr('تم', 'Done')); }}>
                🛵 {s.delivery_mode === 'platform' ? tr('دليفري المنصة ✓', 'Platform delivery ✓') : tr('خلّي التوصيل علينا', 'Use platform delivery')}</button>
              <button className="btn btn-sm" onClick={() => { setActAs({ id: s.id, name: s.name }); nav('/merchant'); }}>🛠️ {tr('ادخل كصاحب المحل', 'Manage as owner')}</button>
              <Link to={`/shop/${s.id}`} className="btn btn-sm btn-ghost">👁️ {tr('عرض', 'View')}</Link>
              <button className="btn btn-sm btn-ghost" style={{ color: 'var(--red)' }} onClick={() => { setDel(s); setDelName(''); setDelBlocked(false); }}><Trash2 size={15} /> {tr('حذف', 'Delete')}</button>
            </div>
          </div>))}
        </div>
      )}
      <Modal open={!!reasonFor} onClose={() => setReasonFor(null)} title={reasonFor?.status === 'rejected' ? tr('رفض المحل', 'Reject shop') : tr('إيقاف المحل', 'Suspend shop')}
        footer={<button className="btn btn-danger" disabled={!reason.trim() || !!busy} onClick={() => setStatus(reasonFor!.shop, reasonFor!.status, reason)}>{tr('تأكيد', 'Confirm')}</button>}>
        <label className="field"><span>{tr('السبب (بيوصل للتاجر)', 'Reason (sent to merchant)')}</span><input className="input" value={reason} onChange={(e) => setReason(e.target.value)} /></label>
      </Modal>
      {del && <Modal open onClose={() => setDel(null)} title={`${tr('حذف المحل', 'Delete shop')} – ${del.name}`}
        footer={delBlocked
          ? <button className="btn btn-danger" disabled={!!busy || del.status === 'suspended'} onClick={() => { setReasonFor({ shop: del, status: 'suspended' }); setReason(tr('إيقاف نهائي', 'Permanently suspended')); setDel(null); }}>{tr('إيقاف المحل نهائياً بدل الحذف', 'Suspend instead')}</button>
          : <button className="btn btn-danger" disabled={!!busy || delName.trim() !== del.name.trim()} onClick={async () => {
              const ok = await run('del', async () => {
                try { await rpc('admin_delete_shop', { p_shop: del.id, p_confirm_name: delName }); }
                catch (e) { if (String((e as Error).message).includes('SHOP_HAS_ORDERS')) setDelBlocked(true); throw e; }
              }, tr('تم حذف المحل', 'Shop deleted'));
              if (ok) { setDel(null); list.reload(true); onChange(); }
            }}><Trash2 size={16} /> {tr('حذف نهائي', 'Delete permanently')}</button>}>
        {delBlocked ? (
          <div className="alert alert-warn">{tr('المحل ده عليه طلبات، فمينفعش يتمسح علشان سجل المبيعات والعمولات ومتابعة الطلبات. الأنسب توقفه نهائياً: هيختفي من التطبيق والسجلات تفضل محفوظة.', 'This shop has orders; deleting would erase sales and commission history. Suspend it instead — it disappears from the app and records are kept.')}</div>
        ) : (<>
          <div className="alert alert-danger">{tr('الحذف نهائي ومش بيترجع: المحل ومنتجاته ومنيوه وصوره ومنشوراته وكوبوناته هيتمسحوا. ولو صاحبه مالوش محلات تانية هيرجع عميل عادي ويقدر يسجل من جديد.', 'Permanent: the shop, its products, menu, posts and coupons are removed. If the owner has no other shop they become a normal customer again.')}</div>
          <p className="muted">{tr('الحذف متاح بس للمحلات اللي ملهاش طلبات (زي المحلات التجريبية).', 'Only shops without orders (e.g. test shops) can be deleted.')}</p>
          <label className="field"><span>{tr(`للتأكيد اكتب اسم المحل: "${del.name}"`, `Type the shop name to confirm: "${del.name}"`)}</span>
            <input className="input" value={delName} onChange={(e) => setDelName(e.target.value)} autoFocus /></label>
        </>)}
      </Modal>}
      {money && <Modal open onClose={() => setMoney(null)} title={`${tr('العمولة والتمييز', 'Commission & featuring')} – ${money.shop.name}`}
        footer={<button className="btn" disabled={!!busy} onClick={() => run('m', async () => {
          await rpc('admin_update_shop_monetization', { p_shop: money.shop.id, p_commission_rate: money.rate === '' ? null : Number(money.rate) / 100,
            p_featured: money.featured, p_featured_until: money.featured && money.until ? new Date(money.until + 'T23:59:59').toISOString() : null });
          setMoney(null); list.reload(true);
        }, tr('تم الحفظ', 'Saved'))}>{tr('حفظ', 'Save')}</button>}>
        <label className="field"><span>{tr('نسبة عمولة خاصة % (فاضي = النسبة العامة)', 'Custom commission % (empty = default)')}</span>
          <input className="input" type="number" min="0" max="100" step="0.5" value={money.rate} onChange={(e) => setMoney({ ...money, rate: e.target.value })} /></label>
        <label className="check"><input type="checkbox" checked={money.featured} onChange={(e) => setMoney({ ...money, featured: e.target.checked })} />{tr('محل مميز (يظهر أولاً)', 'Featured shop (shown first)')}</label>
        {money.featured && <label className="field"><span>{tr('مميز لحد (فاضي = بدون انتهاء)', 'Featured until (empty = no end)')}</span>
          <input className="input" type="date" value={money.until} onChange={(e) => setMoney({ ...money, until: e.target.value })} /></label>}
        <small className="muted">{tr('سجل مبلغ التمييز المحصل من صفحة "الاشتراكات والعمولات".', 'Record the collected featuring fee in "Subscriptions & commissions".')}</small>
      </Modal>}
    </div>
  );
}
