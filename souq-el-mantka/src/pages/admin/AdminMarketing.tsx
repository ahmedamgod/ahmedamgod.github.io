import { useState } from 'react';
import { Plus, Pencil, Trash2 } from 'lucide-react';
import { supabase, must } from '../../lib/supabase';
import { useLang } from '../../lib/i18n';
import { useAuth } from '../../lib/auth';
import { useCategories, useQuery } from '../../lib/data';
import { dateTime, money } from '../../lib/format';
import { Badge, Empty, Modal, Spinner, Tabs, useAction } from '../../components/ui';
import { ImageUpload } from '../../components/ImageUpload';
import { blankCoupon, Coupon, CouponForm, couponRow, CouponTable } from '../merchant/Offers';

interface Ad { id?: string; title_ar: string; title_en: string | null; subtitle_ar: string | null; subtitle_en: string | null; image_url: string | null; bg_color: string;
  placement: string; link_type: string; link_value: string | null; shop_id: string | null; price: number; starts_at: string; ends_at: string | null; is_active: boolean; sort_order: number; impressions?: number; clicks?: number }

export default function AdminMarketing() {
  const { tr, lang, pick } = useLang();
  const { session } = useAuth();
  const cats = useCategories() ?? [];
  const [tab, setTab] = useState<'ads' | 'coupons'>('ads');
  const [ad, setAd] = useState<Ad | null>(null);
  const [coupon, setCoupon] = useState<typeof blankCoupon | null>(null);
  const { busy, run } = useAction();
  const ads = useQuery(async () => must(await supabase.from('advertisements').select('*').order('sort_order')) as Ad[], []);
  const coupons = useQuery(async () => must(await supabase.from('coupons').select('*').is('shop_id', null).order('created_at', { ascending: false })) as Coupon[], []);
  const shops = useQuery(async () => must(await supabase.from('shops').select('id,name').eq('status', 'approved').order('name')) as { id: string; name: string }[], []);

  const saveAd = () => run('ad', async () => {
    const a = ad!; const { id, impressions, clicks, ...row } = a; void impressions; void clicks;
    const r = { ...row, ends_at: row.ends_at || null, link_value: row.link_value || null, shop_id: row.link_type === 'shop' ? row.link_value : row.shop_id };
    if (id) must(await supabase.from('advertisements').update(r).eq('id', id)); else must(await supabase.from('advertisements').insert(r));
    setAd(null); ads.reload(true);
  }, tr('تم الحفظ', 'Saved'));

  return (
    <div>
      <Tabs value={tab} onChange={setTab} items={[{ id: 'ads', label: tr('الإعلانات والحملات', 'Ads & campaigns') }, { id: 'coupons', label: tr('كوبونات المنصة', 'Platform coupons') }]} />
      {tab === 'ads' && (<>
        <button className="btn" style={{ marginBottom: '1rem' }} onClick={() => setAd({ title_ar: '', title_en: '', subtitle_ar: '', subtitle_en: '', image_url: null, bg_color: '#123C32', placement: 'home_banner', link_type: 'none', link_value: null, shop_id: null, price: 0, starts_at: new Date().toISOString(), ends_at: null, is_active: true, sort_order: 0 })}><Plus size={16} /> {tr('إعلان جديد', 'New ad')}</button>
        {ads.loading ? <Spinner /> : !ads.data?.length ? <Empty title={tr('مفيش إعلانات', 'No ads')} /> : <div className="table-wrap"><table className="table">
          <thead><tr><th>{tr('الإعلان', 'Ad')}</th><th>{tr('المكان', 'Placement')}</th><th>{tr('الرابط', 'Link')}</th><th>{tr('السعر', 'Price')}</th><th>{tr('الفترة', 'Period')}</th><th>{tr('فعال', 'Active')}</th><th></th></tr></thead>
          <tbody>{ads.data.map((a) => <tr key={a.id}><td><span style={{ display: 'inline-block', width: 14, height: 14, borderRadius: 4, background: a.bg_color }} /> <b>{a.title_ar}</b><br /><small className="muted">{a.subtitle_ar}</small></td>
            <td>{a.placement}</td><td>{a.link_type}</td><td>{money(a.price, lang)}</td><td><small>{dateTime(a.starts_at, lang)}<br />{a.ends_at ? dateTime(a.ends_at, lang) : '∞'}</small></td>
            <td><input type="checkbox" checked={a.is_active} onChange={() => run(a.id!, async () => { must(await supabase.from('advertisements').update({ is_active: !a.is_active }).eq('id', a.id!)); ads.reload(true); })} /></td>
            <td><div className="row" style={{ gap: '.2rem' }}><button className="icon-btn" onClick={() => setAd(a)}><Pencil size={16} /></button>
              <button className="icon-btn" style={{ color: 'var(--red)' }} onClick={() => confirm(tr('حذف الإعلان؟', 'Delete ad?')) && run(a.id!, async () => { must(await supabase.from('advertisements').delete().eq('id', a.id!)); ads.reload(true); })}><Trash2 size={16} /></button></div></td></tr>)}</tbody></table></div>}
      </>)}
      {tab === 'coupons' && (<>
        <button className="btn" style={{ marginBottom: '1rem' }} onClick={() => setCoupon({ ...blankCoupon })}><Plus size={16} /> {tr('كوبون للمنصة كلها', 'Platform-wide coupon')}</button>
        {!coupons.data?.length ? <Empty title={tr('مفيش كوبونات', 'No coupons')} /> :
          <CouponTable rows={coupons.data} onToggle={(c) => run(c.id, async () => { must(await supabase.from('coupons').update({ is_active: !c.is_active }).eq('id', c.id)); coupons.reload(true); })}
            onDelete={(c) => confirm(tr('حذف؟', 'Delete?')) && run(c.id, async () => { must(await supabase.from('coupons').delete().eq('id', c.id)); coupons.reload(true); })} />}
        <p className="muted" style={{ marginTop: '.6rem' }}>{tr('ملاحظة: خصم كوبونات المنصة بيتخصم من إجمالي الطلب اللي بيدفعه العميل للتاجر؛ اتفق مع التجار على طريقة التعويض.', 'Note: platform coupon discounts reduce what the customer pays the merchant; agree on compensation with merchants.')}</p>
      </>)}

      {ad && <Modal open onClose={() => setAd(null)} title={tr('إعلان', 'Advertisement')} wide footer={<button className="btn" disabled={busy === 'ad' || !ad.title_ar} onClick={saveAd}>{tr('حفظ', 'Save')}</button>}>
        <div className="grid-2 stack-sm">
          <label className="field"><span>{tr('العنوان عربي', 'Title AR')}</span><input className="input" value={ad.title_ar} onChange={(e) => setAd({ ...ad, title_ar: e.target.value })} /></label>
          <label className="field"><span>{tr('العنوان إنجليزي', 'Title EN')}</span><input className="input" value={ad.title_en ?? ''} onChange={(e) => setAd({ ...ad, title_en: e.target.value })} /></label>
          <label className="field"><span>{tr('وصف عربي', 'Subtitle AR')}</span><input className="input" value={ad.subtitle_ar ?? ''} onChange={(e) => setAd({ ...ad, subtitle_ar: e.target.value })} /></label>
          <label className="field"><span>{tr('وصف إنجليزي', 'Subtitle EN')}</span><input className="input" value={ad.subtitle_en ?? ''} onChange={(e) => setAd({ ...ad, subtitle_en: e.target.value })} /></label>
          <label className="field"><span>{tr('المكان', 'Placement')}</span><select className="input" value={ad.placement} onChange={(e) => setAd({ ...ad, placement: e.target.value })}>
            <option value="home_banner">{tr('بانر الرئيسية', 'Home banner')}</option><option value="campaign">{tr('حملة ترويجية', 'Promotional campaign')}</option><option value="category_top">{tr('أعلى القسم', 'Category top')}</option></select></label>
          <label className="field"><span>{tr('نوع الرابط', 'Link type')}</span><select className="input" value={ad.link_type} onChange={(e) => setAd({ ...ad, link_type: e.target.value, link_value: null })}>
            <option value="none">{tr('بدون', 'None')}</option><option value="shop">{tr('محل', 'Shop')}</option><option value="category">{tr('قسم', 'Category')}</option><option value="url">URL</option></select></label>
          {ad.link_type === 'shop' && <label className="field"><span>{tr('المحل', 'Shop')}</span><select className="input" value={ad.link_value ?? ''} onChange={(e) => setAd({ ...ad, link_value: e.target.value })}><option value="">—</option>{(shops.data ?? []).map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></label>}
          {ad.link_type === 'category' && <label className="field"><span>{tr('القسم', 'Category')}</span><select className="input" value={ad.link_value ?? ''} onChange={(e) => setAd({ ...ad, link_value: e.target.value })}><option value="">—</option>{cats.map((c) => <option key={c.id} value={c.id}>{pick(c)}</option>)}</select></label>}
          {ad.link_type === 'url' && <label className="field"><span>URL</span><input className="input" dir="ltr" value={ad.link_value ?? ''} onChange={(e) => setAd({ ...ad, link_value: e.target.value })} /></label>}
          <label className="field"><span>{tr('السعر المتفق عليه', 'Agreed price')}</span><input className="input" type="number" min="0" value={ad.price} onChange={(e) => setAd({ ...ad, price: Number(e.target.value) })} /></label>
          <label className="field"><span>{tr('لون الخلفية', 'Background')}</span><input className="input" type="color" value={ad.bg_color} onChange={(e) => setAd({ ...ad, bg_color: e.target.value })} /></label>
          <label className="field"><span>{tr('يبدأ', 'Starts')}</span><input className="input" type="date" value={ad.starts_at.slice(0, 10)} onChange={(e) => setAd({ ...ad, starts_at: new Date(e.target.value).toISOString() })} /></label>
          <label className="field"><span>{tr('ينتهي', 'Ends')}</span><input className="input" type="date" value={ad.ends_at?.slice(0, 10) ?? ''} onChange={(e) => setAd({ ...ad, ends_at: e.target.value ? new Date(e.target.value + 'T23:59:59').toISOString() : null })} /></label>
          <label className="field"><span>{tr('الترتيب', 'Order')}</span><input className="input" type="number" value={ad.sort_order} onChange={(e) => setAd({ ...ad, sort_order: Number(e.target.value) })} /></label>
        </div>
        <span className="label">{tr('صورة الإعلان', 'Ad image')}</span>
        <ImageUpload value={ad.image_url ? [ad.image_url] : []} onChange={(u) => setAd({ ...ad, image_url: u[0] ?? null })} folder="ads" />
        <div style={{ marginTop: '.6rem' }}><Badge tone="info">{tr('سجّل المبلغ المحصل من "الاشتراكات والعمولات ← المدفوعات"', 'Record the payment under Subscriptions & commissions → Payments')}</Badge></div>
      </Modal>}
      {coupon && <Modal open onClose={() => setCoupon(null)} title={tr('كوبون للمنصة', 'Platform coupon')} wide
        footer={<button className="btn" disabled={busy === 'cp' || coupon.code.length < 3} onClick={() => run('cp', async () => { must(await supabase.from('coupons').insert(couponRow(coupon, null, session?.user.id))); setCoupon(null); coupons.reload(true); }, tr('تم', 'Done'))}>{tr('حفظ', 'Save')}</button>}>
        <CouponForm value={coupon} onChange={setCoupon} /></Modal>}
    </div>
  );
}
