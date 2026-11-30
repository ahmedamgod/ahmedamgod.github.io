import { useState } from 'react';
import { Plus, Pencil } from 'lucide-react';
import { supabase, must, rpc } from '../../lib/supabase';
import { useLang } from '../../lib/i18n';
import { invalidate, useQuery } from '../../lib/data';
import { money } from '../../lib/format';
import type { Category, City, Neighborhood, Product } from '../../lib/types';
import { Badge, CATEGORY_ICONS, CategoryIcon, Empty, Modal, Spinner, useAction } from '../../components/ui';

// ---------------------------------------------------------------- categories
export function AdminCategories() {
  const { tr } = useLang();
  const { busy, run } = useAction();
  const [edit, setEdit] = useState<Partial<Category> | null>(null);
  const list = useQuery(async () => must(await supabase.from('categories').select('*').order('sort_order')) as Category[], []);
  const save = () => run('save', async () => {
    const e = edit!;
    const row = { slug: e.slug, name_ar: e.name_ar, name_en: e.name_en, icon: e.icon ?? 'store', color: e.color ?? '#2E8B57', sort_order: Number(e.sort_order ?? 0), is_active: e.is_active ?? true };
    if (e.id) must(await supabase.from('categories').update(row).eq('id', e.id)); else must(await supabase.from('categories').insert(row));
    invalidate('categories'); setEdit(null); list.reload(true);
  }, tr('تم الحفظ', 'Saved'));
  return (
    <div>
      <button className="btn" style={{ marginBottom: '1rem' }} onClick={() => setEdit({ is_active: true, icon: 'store', color: '#2E8B57', sort_order: (list.data?.length ?? 0) + 1 })}><Plus size={17} /> {tr('قسم جديد', 'New category')}</button>
      {list.loading ? <Spinner /> : <div className="table-wrap"><table className="table">
        <thead><tr><th></th><th>{tr('الاسم', 'Name')}</th><th>slug</th><th>{tr('الترتيب', 'Order')}</th><th>{tr('فعال', 'Active')}</th><th></th></tr></thead>
        <tbody>{(list.data ?? []).map((c) => (
          <tr key={c.id}><td><span className="cat-ic" style={{ background: c.color, width: 38, height: 38, borderRadius: 12 }}><CategoryIcon name={c.icon} size={18} /></span></td>
            <td><b>{c.name_ar}</b><br /><small className="muted">{c.name_en}</small></td><td className="ltr">{c.slug}</td><td>{c.sort_order}</td>
            <td><input type="checkbox" checked={c.is_active} onChange={() => run(String(c.id), async () => { must(await supabase.from('categories').update({ is_active: !c.is_active }).eq('id', c.id)); invalidate('categories'); list.reload(true); })} /></td>
            <td><button className="icon-btn" onClick={() => setEdit(c)}><Pencil size={16} /></button></td></tr>))}</tbody>
      </table></div>}
      {edit && <Modal open onClose={() => setEdit(null)} title={edit.id ? tr('تعديل قسم', 'Edit category') : tr('قسم جديد', 'New category')}
        footer={<button className="btn" disabled={busy === 'save' || !edit.name_ar || !edit.name_en || !edit.slug} onClick={save}>{tr('حفظ', 'Save')}</button>}>
        <div className="grid-2">
          <label className="field"><span>{tr('الاسم بالعربي', 'Arabic name')}</span><input className="input" value={edit.name_ar ?? ''} onChange={(e) => setEdit({ ...edit, name_ar: e.target.value })} /></label>
          <label className="field"><span>{tr('الاسم بالإنجليزي', 'English name')}</span><input className="input" dir="ltr" value={edit.name_en ?? ''} onChange={(e) => setEdit({ ...edit, name_en: e.target.value })} /></label>
          <label className="field"><span>slug (a-z, 0-9, -)</span><input className="input" dir="ltr" value={edit.slug ?? ''} onChange={(e) => setEdit({ ...edit, slug: e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '') })} /></label>
          <label className="field"><span>{tr('الترتيب', 'Sort order')}</span><input className="input" type="number" value={edit.sort_order ?? 0} onChange={(e) => setEdit({ ...edit, sort_order: Number(e.target.value) })} /></label>
          <label className="field"><span>{tr('الأيقونة', 'Icon')}</span><select className="input" value={edit.icon} onChange={(e) => setEdit({ ...edit, icon: e.target.value })}>{Object.keys(CATEGORY_ICONS).map((k) => <option key={k}>{k}</option>)}</select></label>
          <label className="field"><span>{tr('اللون', 'Color')}</span><input className="input" type="color" value={edit.color} onChange={(e) => setEdit({ ...edit, color: e.target.value })} /></label>
        </div>
      </Modal>}
    </div>
  );
}

// ---------------------------------------------------------------- locations
export function AdminLocations() {
  const { tr } = useLang();
  const { busy, run } = useAction();
  const [city, setCity] = useState<Partial<City> | null>(null);
  const [hood, setHood] = useState<Partial<Neighborhood> | null>(null);
  const data = useQuery(async () => ({
    cities: must(await supabase.from('cities').select('*').order('name_ar')) as City[],
    hoods: must(await supabase.from('neighborhoods').select('*').order('name_ar')) as Neighborhood[],
  }), []);
  const done = () => { invalidate('cities'); invalidate('neighborhoods'); setCity(null); setHood(null); data.reload(true); };
  const saveCity = () => run('c', async () => {
    const c = city!; const row = { name_ar: c.name_ar, name_en: c.name_en, governorate_ar: c.governorate_ar, governorate_en: c.governorate_en, lat: c.lat ?? null, lng: c.lng ?? null, is_active: c.is_active ?? true };
    if (c.id) must(await supabase.from('cities').update(row).eq('id', c.id)); else must(await supabase.from('cities').insert(row)); done();
  }, tr('تم الحفظ', 'Saved'));
  const saveHood = () => run('h', async () => {
    const h = hood!; const row = { city_id: h.city_id, name_ar: h.name_ar, name_en: h.name_en, lat: h.lat ?? null, lng: h.lng ?? null, is_active: h.is_active ?? true };
    if (h.id) must(await supabase.from('neighborhoods').update(row).eq('id', h.id)); else must(await supabase.from('neighborhoods').insert(row)); done();
  }, tr('تم الحفظ', 'Saved'));
  if (data.loading) return <Spinner />;
  return (
    <div>
      <div className="alert alert-info">{tr('ابدأ بكوم أمبو، وضيف مدن ومناطق جديدة لما تتوسع في باقي مصر.', 'Start with Kom Ombo and add cities/areas as you expand across Egypt.')}</div>
      <button className="btn" onClick={() => setCity({ governorate_ar: 'أسوان', governorate_en: 'Aswan', is_active: true })}><Plus size={17} /> {tr('مدينة جديدة', 'New city')}</button>
      {data.data!.cities.map((c) => (
        <div className="card" key={c.id}>
          <div className="card-title"><h3>{c.name_ar} – {c.governorate_ar} {!c.is_active && <Badge>{tr('غير مفعلة', 'Inactive')}</Badge>}</h3>
            <div className="row"><button className="btn btn-ghost btn-sm" onClick={() => setCity(c)}><Pencil size={14} /></button>
              <button className="btn btn-soft btn-sm" onClick={() => setHood({ city_id: c.id, is_active: true, lat: c.lat, lng: c.lng })}><Plus size={14} /> {tr('منطقة', 'Area')}</button></div></div>
          <div className="row" style={{ gap: '.4rem' }}>{data.data!.hoods.filter((h) => h.city_id === c.id).map((h) => (
            <button key={h.id} className={`badge ${h.is_active ? 'badge-ok' : 'badge-muted'}`} style={{ border: 'none', cursor: 'pointer', padding: '.35rem .8rem' }} onClick={() => setHood(h)}>{h.name_ar}</button>))}</div>
        </div>))}
      {city && <Modal open onClose={() => setCity(null)} title={tr('مدينة', 'City')} footer={<button className="btn" disabled={busy === 'c' || !city.name_ar || !city.name_en} onClick={saveCity}>{tr('حفظ', 'Save')}</button>}>
        <div className="grid-2">
          {(['name_ar', 'name_en', 'governorate_ar', 'governorate_en'] as const).map((k) => <label key={k} className="field"><span>{k}</span><input className="input" value={(city[k] as string) ?? ''} onChange={(e) => setCity({ ...city, [k]: e.target.value })} /></label>)}
          <label className="field"><span>lat</span><input className="input" type="number" step="any" value={city.lat ?? ''} onChange={(e) => setCity({ ...city, lat: e.target.value ? Number(e.target.value) : null })} /></label>
          <label className="field"><span>lng</span><input className="input" type="number" step="any" value={city.lng ?? ''} onChange={(e) => setCity({ ...city, lng: e.target.value ? Number(e.target.value) : null })} /></label>
        </div>
        <label className="check"><input type="checkbox" checked={city.is_active ?? true} onChange={(e) => setCity({ ...city, is_active: e.target.checked })} />{tr('مفعلة', 'Active')}</label>
      </Modal>}
      {hood && <Modal open onClose={() => setHood(null)} title={tr('منطقة / حي', 'Neighborhood')} footer={<button className="btn" disabled={busy === 'h' || !hood.name_ar || !hood.name_en} onClick={saveHood}>{tr('حفظ', 'Save')}</button>}>
        <div className="grid-2">
          <label className="field"><span>{tr('الاسم بالعربي', 'Arabic name')}</span><input className="input" value={hood.name_ar ?? ''} onChange={(e) => setHood({ ...hood, name_ar: e.target.value })} /></label>
          <label className="field"><span>{tr('الاسم بالإنجليزي', 'English name')}</span><input className="input" value={hood.name_en ?? ''} onChange={(e) => setHood({ ...hood, name_en: e.target.value })} /></label>
          <label className="field"><span>lat</span><input className="input" type="number" step="any" value={hood.lat ?? ''} onChange={(e) => setHood({ ...hood, lat: e.target.value ? Number(e.target.value) : null })} /></label>
          <label className="field"><span>lng</span><input className="input" type="number" step="any" value={hood.lng ?? ''} onChange={(e) => setHood({ ...hood, lng: e.target.value ? Number(e.target.value) : null })} /></label>
        </div>
        <label className="check"><input type="checkbox" checked={hood.is_active ?? true} onChange={(e) => setHood({ ...hood, is_active: e.target.checked })} />{tr('مفعلة', 'Active')}</label>
      </Modal>}
    </div>
  );
}

// ---------------------------------------------------------------- products (moderation + sponsorship)
type PRow = Product & { shops: { name: string } };
export function AdminProducts() {
  const { tr, lang } = useLang();
  const { busy, run } = useAction();
  const [q, setQ] = useState('');
  const [term, setTerm] = useState('');
  const [sponsor, setSponsor] = useState<{ p: PRow; until: string } | null>(null);
  const list = useQuery(async () => {
    let qb = supabase.from('products').select('*, shops(name)').eq('is_deleted', false).order('created_at', { ascending: false }).limit(200);
    if (term) qb = qb.ilike('name', `%${term.replace(/[%_,()]/g, ' ')}%`);
    return must(await qb) as PRow[];
  }, [term]);
  return (
    <div>
      <form className="row" style={{ marginBottom: '1rem' }} onSubmit={(e) => { e.preventDefault(); setTerm(q); }}>
        <input className="input" style={{ maxWidth: 340 }} value={q} onChange={(e) => setQ(e.target.value)} placeholder={tr('بحث عن منتج', 'Search products')} /><button className="btn">{tr('بحث', 'Search')}</button></form>
      {list.loading ? <Spinner /> : !list.data?.length ? <Empty title={tr('مفيش منتجات', 'No products')} /> : <div className="table-wrap"><table className="table">
        <thead><tr><th>{tr('المنتج', 'Product')}</th><th>{tr('المحل', 'Shop')}</th><th>{tr('السعر', 'Price')}</th><th>{tr('متاح', 'Available')}</th><th>{tr('ممول', 'Sponsored')}</th><th></th></tr></thead>
        <tbody>{list.data.map((p) => (
          <tr key={p.id}><td><b>{p.name}</b></td><td>{p.shops?.name}</td><td>{money(p.price, lang)}</td>
            <td><input type="checkbox" checked={p.is_available} onChange={() => run(p.id, async () => { must(await supabase.from('products').update({ is_available: !p.is_available }).eq('id', p.id)); list.reload(true); })} /></td>
            <td>{p.is_sponsored ? <button className="badge badge-warn" style={{ border: 'none', cursor: 'pointer' }} onClick={() => run(p.id, async () => { await rpc('admin_set_product_sponsored', { p_product: p.id, p_sponsored: false }); list.reload(true); })}>★ {tr('إلغاء', 'Remove')}</button>
              : <button className="btn btn-soft btn-sm" onClick={() => setSponsor({ p, until: '' })}>{tr('تمويل', 'Sponsor')}</button>}</td>
            <td><button className="btn btn-ghost btn-sm" style={{ color: 'var(--red)' }} disabled={busy === p.id} onClick={() => confirm(tr('إخفاء المنتج (حذف)؟', 'Remove product?')) && run(p.id, async () => { must(await supabase.from('products').update({ is_deleted: true }).eq('id', p.id)); list.reload(true); })}>{tr('حذف', 'Remove')}</button></td></tr>))}</tbody>
      </table></div>}
      {sponsor && <Modal open onClose={() => setSponsor(null)} title={`${tr('منتج ممول', 'Sponsored product')} – ${sponsor.p.name}`}
        footer={<button className="btn" onClick={() => run('sp', async () => { await rpc('admin_set_product_sponsored', { p_product: sponsor.p.id, p_sponsored: true, p_until: sponsor.until ? new Date(sponsor.until + 'T23:59:59').toISOString() : null }); setSponsor(null); list.reload(true); }, tr('تم', 'Done'))}>{tr('حفظ', 'Save')}</button>}>
        <label className="field"><span>{tr('ينتهي في', 'Until')}</span><input className="input" type="date" value={sponsor.until} onChange={(e) => setSponsor({ ...sponsor, until: e.target.value })} /></label>
      </Modal>}
    </div>
  );
}
