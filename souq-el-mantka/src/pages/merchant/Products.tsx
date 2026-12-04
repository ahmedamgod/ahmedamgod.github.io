import { useState } from 'react';
import { Plus, Pencil, Trash2, Package, X, ListPlus, LayoutGrid, List, Camera, EyeOff, Eye } from 'lucide-react';
import { supabase, must } from '../../lib/supabase';
import { useLang } from '../../lib/i18n';
import { useQuery } from '../../lib/data';
import { money } from '../../lib/format';
import type { MenuSection, OptionGroup, Product } from '../../lib/types';
import { Badge, Empty, Modal, Spinner, useAction } from '../../components/ui';
import { ImageUpload } from '../../components/ImageUpload';
import { useMerchant } from './MerchantApp';
import { ProductSheet } from './ProductSheet';

interface OptDraft { id?: string; name: string; price_delta: string; is_available: boolean }
interface GroupDraft { id?: string; name: string; type: 'single' | 'multi'; required: boolean; max_select: string; options: OptDraft[] }
const blank = { id: '', name: '', name_en: '', description: '', price: '', compare_at_price: '', unit: 'piece', is_available: true,
  track: false, quantity: '0', low: '3', images: [] as string[], section_id: '', groups: [] as GroupDraft[] };

const SIZE_TEMPLATE = (tr: (a: string, b: string) => string): GroupDraft => ({ name: tr('الحجم', 'Size'), type: 'single', required: true, max_select: '',
  options: [{ name: tr('صغير', 'Small'), price_delta: '0', is_available: true }, { name: tr('وسط', 'Medium'), price_delta: '10', is_available: true }, { name: tr('كبير', 'Large'), price_delta: '20', is_available: true }] });
const EXTRAS_TEMPLATE = (tr: (a: string, b: string) => string): GroupDraft => ({ name: tr('إضافات', 'Extras'), type: 'multi', required: false, max_select: '',
  options: [{ name: tr('جبنة إضافية', 'Extra cheese'), price_delta: '5', is_available: true }] });

export default function Products() {
  const { tr, lang } = useLang();
  const { shop, reloadShop } = useMerchant();
  const [view, setView] = useState<'grid' | 'table'>(() => { try { return (localStorage.getItem('souq.m.view') as 'grid' | 'table') || 'grid'; } catch { return 'grid'; } });
  const [only, setOnly] = useState<'' | 'noimg' | 'nosec' | 'off'>('');
  const setViewSaved = (v: 'grid' | 'table') => { setView(v); try { localStorage.setItem('souq.m.view', v); } catch { /* ignore */ } };
  const [edit, setEdit] = useState<typeof blank | null>(null);
  const [q, setQ] = useState('');
  const [secEdit, setSecEdit] = useState<{ id?: string; name: string; name_en: string } | null>(null);
  const { busy, run } = useAction();
  const list = useQuery(async () => must(await supabase.from('products')
    .select('*, product_images(id,url,sort_order), inventory(quantity,low_stock_threshold), product_option_groups(*, product_options(*))')
    .eq('shop_id', shop.id).eq('is_deleted', false).order('sort_order').order('created_at', { ascending: false })) as Product[], [shop.id]);
  const sections = useQuery(async () => must(await supabase.from('menu_sections').select('*').eq('shop_id', shop.id).order('sort_order')) as MenuSection[], [shop.id]);

  function open(p?: Product, sectionId?: string) {
    setEdit(p ? {
      id: p.id, name: p.name, name_en: p.name_en ?? '', description: p.description ?? '', price: String(p.price),
      compare_at_price: p.compare_at_price ? String(p.compare_at_price) : '', unit: p.unit, is_available: p.is_available,
      track: p.inventory?.quantity != null, quantity: String(p.inventory?.quantity ?? 0), low: String(p.inventory?.low_stock_threshold ?? 3),
      images: [...(p.product_images ?? [])].sort((a, b) => a.sort_order - b.sort_order).map((i) => i.url), section_id: p.section_id ?? '',
      groups: [...(p.product_option_groups ?? [])].sort((a, b) => a.sort_order - b.sort_order).map((g: OptionGroup) => ({
        id: g.id, name: g.name, type: g.type, required: g.required, max_select: g.max_select ? String(g.max_select) : '',
        options: [...(g.product_options ?? [])].sort((a, b) => a.sort_order - b.sort_order)
          .map((o) => ({ id: o.id, name: o.name, price_delta: String(o.price_delta), is_available: o.is_available })),
      })),
    } : { ...blank, section_id: sectionId ?? sections.data?.[0]?.id ?? '' });
  }

  /** Upsert option groups/options, keeping ids stable so customers' carts stay valid. */
  async function saveOptions(productId: string, groups: GroupDraft[]) {
    const existing = must(await supabase.from('product_option_groups').select('id, product_options(id)').eq('product_id', productId)) as { id: string; product_options: { id: string }[] }[];
    const keepGroups = groups.filter((g) => g.id).map((g) => g.id!);
    const dropGroups = existing.filter((g) => !keepGroups.includes(g.id)).map((g) => g.id);
    if (dropGroups.length) must(await supabase.from('product_option_groups').delete().in('id', dropGroups));
    for (const [gi, g] of groups.entries()) {
      const row = { product_id: productId, name: g.name.trim(), type: g.type, required: g.required, sort_order: gi,
        max_select: g.type === 'multi' && g.max_select ? Number(g.max_select) : null };
      let gid = g.id;
      if (gid) must(await supabase.from('product_option_groups').update(row).eq('id', gid));
      else gid = (must(await supabase.from('product_option_groups').insert(row).select('id').single()) as { id: string }).id;
      const prev = existing.find((e) => e.id === gid)?.product_options.map((o) => o.id) ?? [];
      const keep = g.options.filter((o) => o.id).map((o) => o.id!);
      const drop = prev.filter((id) => !keep.includes(id));
      if (drop.length) must(await supabase.from('product_options').delete().in('id', drop));
      for (const [oi, o] of g.options.entries()) {
        const orow = { group_id: gid, name: o.name.trim(), price_delta: Number(o.price_delta || 0), is_available: o.is_available, sort_order: oi };
        if (o.id) must(await supabase.from('product_options').update(orow).eq('id', o.id));
        else must(await supabase.from('product_options').insert(orow));
      }
    }
  }

  async function save() {
    const e = edit!;
    const ok = await run('save', async () => {
      const row = {
        shop_id: shop.id, name: e.name.trim(), name_en: e.name_en.trim() || null, description: e.description.trim() || null,
        price: Number(e.price), compare_at_price: e.compare_at_price ? Number(e.compare_at_price) : null, unit: e.unit || 'piece',
        is_available: e.is_available, section_id: e.section_id || null,
      };
      if (!row.name || !(row.price >= 0) || e.price === '') throw new Error(tr('الاسم والسعر مطلوبين', 'Name and price are required'));
      for (const g of e.groups) {
        if (!g.name.trim()) throw new Error(tr('اكتب اسم كل مجموعة اختيارات (مثلاً: الحجم)', 'Name every option group (e.g. Size)'));
        if (!g.options.length || g.options.some((o) => !o.name.trim())) throw new Error(tr(`كمّل اختيارات "${g.name}"`, `Complete the options of "${g.name}"`));
      }
      let id = e.id;
      if (id) must(await supabase.from('products').update(row).eq('id', id));
      else id = (must(await supabase.from('products').insert(row).select('id').single()) as { id: string }).id;
      must(await supabase.from('inventory').update({ quantity: e.track ? Math.max(0, parseInt(e.quantity || '0')) : null, low_stock_threshold: parseInt(e.low || '3') }).eq('product_id', id));
      must(await supabase.from('product_images').delete().eq('product_id', id));
      if (e.images.length) must(await supabase.from('product_images').insert(e.images.map((url, i) => ({ product_id: id, url, sort_order: i }))));
      await saveOptions(id, e.groups);
    }, tr('تم الحفظ', 'Saved'));
    if (ok) { setEdit(null); list.reload(true); }
  }

  const saveSection = () => run('sec', async () => {
    const s = secEdit!;
    if (!s.name.trim()) throw new Error(tr('اكتب اسم القسم', 'Section name required'));
    if (s.id) must(await supabase.from('menu_sections').update({ name: s.name.trim(), name_en: s.name_en.trim() || null }).eq('id', s.id));
    else must(await supabase.from('menu_sections').insert({ shop_id: shop.id, name: s.name.trim(), name_en: s.name_en.trim() || null, sort_order: (sections.data?.length ?? 0) + 1 }));
    setSecEdit(null); sections.reload(true);
  }, tr('تم الحفظ', 'Saved'));
  const moveSection = (s: MenuSection, dir: -1 | 1) => run(s.id, async () => {
    const arr = [...(sections.data ?? [])]; const i = arr.findIndex((x) => x.id === s.id); const j = i + dir;
    if (j < 0 || j >= arr.length) return;
    [arr[i], arr[j]] = [arr[j], arr[i]];
    for (const [k, x] of arr.entries()) must(await supabase.from('menu_sections').update({ sort_order: k + 1 }).eq('id', x.id));
    sections.reload(true);
  });

  const toggle = (p: Product) => run(p.id, async () => { must(await supabase.from('products').update({ is_available: !p.is_available }).eq('id', p.id)); list.reload(true); });
  const remove = (p: Product) => { if (confirm(tr(`حذف "${p.name}"؟`, `Delete "${p.name}"?`))) run(p.id, async () => { must(await supabase.from('products').update({ is_deleted: true }).eq('id', p.id)); list.reload(true); }, tr('تم الحذف', 'Deleted')); };
  const all = list.data ?? [];
  const hasImg = (p: Product) => (p.product_images ?? []).length > 0;
  const validSec = (p: Product) => !!p.section_id && !!sections.data?.some((s) => s.id === p.section_id);
  const missing = { noimg: all.filter((p) => !hasImg(p)).length, nosec: (sections.data?.length ?? 0) ? all.filter((p) => !validSec(p)).length : 0,
    off: all.filter((p) => !p.is_available || p.inventory?.quantity === 0).length };
  const rows = all.filter((p) => (!q || p.name.includes(q)) && (only !== 'noimg' || !hasImg(p)) && (only !== 'nosec' || !validSec(p))
    && (only !== 'off' || !p.is_available || p.inventory?.quantity === 0));
  const groups = [...(sections.data ?? []).map((s) => ({ id: s.id as string | null, sec: s as MenuSection | null, title: s.name, items: rows.filter((p) => p.section_id === s.id) })),
    { id: null, sec: null, title: (sections.data?.length ?? 0) ? tr('من غير قسم', 'No section') : '', items: rows.filter((p) => !validSec(p)) }]
    .filter((g) => g.items.length || (g.sec && !q && !only));
  const setLayout = (l: 'grid' | 'list') => run('layout', async () => { must(await supabase.from('shops').update({ product_layout: l }).eq('id', shop.id)); await reloadShop(); }, tr('اتغير شكل المحل عند العملاء', 'Updated for customers'));

  const productCard = (p: Product) => {
    const img = [...(p.product_images ?? [])].sort((a, b) => a.sort_order - b.sort_order)[0]?.url;
    const stock = p.inventory?.quantity;
    const off = !p.is_available || stock === 0;
    return (
      <div key={p.id} className={`pcard m ${off ? 'unavailable' : ''}`} onClick={() => open(p)}>
        {img ? <div className="pcard-img"><img src={img} alt="" loading="lazy" /></div>
          : <div className="pcard-img missing"><Camera size={26} />{tr('ضيف صورة', 'Add photo')}</div>}
        <div className="pcard-flags">
          {!p.is_available && <Badge tone="muted">{tr('مخفي', 'Hidden')}</Badge>}
          {stock === 0 && <Badge tone="danger">{tr('خلص', 'Sold out')}</Badge>}
          {(p.product_option_groups ?? []).length > 0 && <Badge tone="info">{tr('أحجام/إضافات', 'Options')}</Badge>}
        </div>
        <div className="pcard-body">
          <h4>{p.name}</h4>
          <div className="row-between" style={{ flexWrap: 'nowrap' }}>
            <span className="price">{money(p.price, lang)}{p.compare_at_price && Number(p.compare_at_price) > Number(p.price) && <del>{money(p.compare_at_price, lang)}</del>}</span>
            <span className="row" style={{ gap: 0, flexWrap: 'nowrap' }} onClick={(e) => e.stopPropagation()}>
              <button className="icon-btn" style={{ width: 34, height: 34 }} disabled={busy === p.id} onClick={() => toggle(p)} aria-label={p.is_available ? tr('إخفاء', 'Hide') : tr('إظهار', 'Show')} title={p.is_available ? tr('إخفاء من المنيو', 'Hide') : tr('إظهار في المنيو', 'Show')}>{p.is_available ? <Eye size={16} /> : <EyeOff size={16} />}</button>
              <button className="icon-btn" style={{ width: 34, height: 34, color: 'var(--red)' }} onClick={() => remove(p)} aria-label={tr('حذف', 'Delete')}><Trash2 size={16} /></button>
            </span>
          </div>
        </div>
      </div>
    );
  };
  const secName = (id: string | null | undefined) => sections.data?.find((s) => s.id === id)?.name;

  // ---------------- options editor helpers
  const setGroup = (gi: number, patch: Partial<GroupDraft>) => setEdit((e) => e && ({ ...e, groups: e.groups.map((g, i) => (i === gi ? { ...g, ...patch } : g)) }));
  const setOpt = (gi: number, oi: number, patch: Partial<OptDraft>) => setGroup(gi, { options: edit!.groups[gi].options.map((o, i) => (i === oi ? { ...o, ...patch } : o)) });

  return (
    <div>
      <div className="card" style={{ marginTop: 0 }}>
        <div className="card-title"><h3>{tr('أقسام المنيو', 'Menu sections')}</h3>
          <button className="btn btn-sm btn-soft" onClick={() => setSecEdit({ name: '', name_en: '' })}><Plus size={15} /> {tr('قسم', 'Section')}</button></div>
        {!sections.data?.length ? <p className="muted" style={{ margin: 0 }}>{tr('قسّم المنيو (مثلاً: مشويات، سندوتشات، مشروبات) علشان العميل يلاقي اللي عايزه بسرعة.', 'Split your menu (e.g. grills, sandwiches, drinks) so customers find things fast.')}</p> : (
          <div className="row" style={{ gap: '.4rem' }}>{sections.data.map((s, i) => (
            <span key={s.id} className="menu-chip" style={{ display: 'inline-flex', alignItems: 'center', gap: '.3rem' }}>
              {i > 0 && <button className="link-btn" onClick={() => moveSection(s, -1)} aria-label="up">▲</button>}
              <button className="link-btn" style={{ color: 'inherit' }} onClick={() => setSecEdit({ id: s.id, name: s.name, name_en: s.name_en ?? '' })}>{s.name}</button>
              <small className="muted">({(list.data ?? []).filter((p) => p.section_id === s.id).length})</small>
              <button className="link-btn" style={{ color: 'var(--red)' }} aria-label={tr('حذف', 'Delete')}
                onClick={() => confirm(tr(`حذف قسم "${s.name}"؟ المنتجات هتفضل موجودة من غير قسم.`, `Delete "${s.name}"? Products stay, without a section.`)) && run(s.id, async () => { must(await supabase.from('menu_sections').delete().eq('id', s.id)); sections.reload(true); list.reload(true); })}><X size={13} /></button>
            </span>))}</div>
        )}
      </div>

      <div className="card">
        <div className="row-between">
          <b>{tr('العملاء بيشوفوا منتجاتك:', 'Customers see your products as:')}</b>
          <div className="seg" style={{ minWidth: 200 }}>
            <button className={shop.product_layout !== 'list' ? 'active' : ''} disabled={busy === 'layout'} onClick={() => shop.product_layout === 'list' && setLayout('grid')}><LayoutGrid size={15} /> {tr('أيقونات', 'Cards')}</button>
            <button className={shop.product_layout === 'list' ? 'active' : ''} disabled={busy === 'layout'} onClick={() => shop.product_layout !== 'list' && setLayout('list')}><List size={15} /> {tr('قايمة', 'List')}</button>
          </div>
        </div>
        <small className="muted">{tr('الأيقونات أحلى لو منتجاتك ليها صور.', 'Cards look best when your products have photos.')}</small>
      </div>

      {all.length > 0 && (missing.noimg + missing.nosec + missing.off) > 0 && (
        <div className="row" style={{ gap: '.4rem', marginTop: '.8rem' }}>
          <small className="muted">{tr('ناقص:', 'Missing:')}</small>
          {missing.noimg > 0 && <button className={`menu-chip ${only === 'noimg' ? 'active' : ''}`} onClick={() => setOnly(only === 'noimg' ? '' : 'noimg')}>📷 {tr(`${missing.noimg} من غير صورة`, `${missing.noimg} without photo`)}</button>}
          {missing.nosec > 0 && <button className={`menu-chip ${only === 'nosec' ? 'active' : ''}`} onClick={() => setOnly(only === 'nosec' ? '' : 'nosec')}>🗂️ {tr(`${missing.nosec} من غير قسم`, `${missing.nosec} without section`)}</button>}
          {missing.off > 0 && <button className={`menu-chip ${only === 'off' ? 'active' : ''}`} onClick={() => setOnly(only === 'off' ? '' : 'off')}>🚫 {tr(`${missing.off} مخفي أو خلص`, `${missing.off} hidden/sold out`)}</button>}
        </div>
      )}

      <div className="row-between" style={{ margin: '1rem 0' }}>
        <input className="input" style={{ maxWidth: 320, flex: 1 }} value={q} onChange={(e) => setQ(e.target.value)} placeholder={tr('بحث في منتجاتك', 'Search products')} />
        <div className="row" style={{ gap: '.3rem', flexWrap: 'nowrap' }}>
          <button className={`icon-btn ${view === 'grid' ? 'active' : ''}`} onClick={() => setViewSaved('grid')} aria-label={tr('أيقونات', 'Cards')} title={tr('أيقونات', 'Cards')} style={view === 'grid' ? { background: 'var(--green-50)', color: 'var(--green)' } : undefined}><LayoutGrid size={18} /></button>
          <button className={`icon-btn ${view === 'table' ? 'active' : ''}`} onClick={() => setViewSaved('table')} aria-label={tr('جدول', 'Table')} title={tr('جدول', 'Table')} style={view === 'table' ? { background: 'var(--green-50)', color: 'var(--green)' } : undefined}><List size={18} /></button>
          <ProductSheet shopId={shop.id} products={all} sections={sections.data ?? []} onDone={() => { list.reload(true); sections.reload(true); }} />
          <button className="btn" onClick={() => open()}><Plus size={18} /> {tr('منتج جديد', 'New product')}</button>
        </div>
      </div>
      {list.loading ? <Spinner /> : !all.length ? <Empty icon={<Package size={32} />} title={tr('مفيش منتجات', 'No products')} hint={tr('أضف منتج منتج، أو دوس "إكسيل" ونزّل كل منتجاتك من شيت واحد.', 'Add products one by one, or tap "Excel" to upload them all from one sheet.')} action={<button className="btn" onClick={() => open()}>{tr('أضف أول منتج', 'Add first product')}</button>} />
      : view === 'grid' ? (
        <div>
          {groups.map((g) => (
            <section key={g.id ?? 'none'}>
              {g.title && <div className="msec-head"><h3>{g.title} <small className="muted">({g.items.length})</small></h3>
                {g.sec && <button className="btn btn-ghost btn-sm" onClick={() => setSecEdit({ id: g.sec!.id, name: g.sec!.name, name_en: g.sec!.name_en ?? '' })}><Pencil size={14} /> {tr('اسم القسم', 'Rename')}</button>}</div>}
              <div className="pgrid">
                {g.items.map((p) => productCard(p))}
                {!only && <button className="pcard-new" onClick={() => open(undefined, g.id ?? '')}><Plus size={26} />{g.sec ? tr(`منتج في "${g.title}"`, `Add to "${g.title}"`) : tr('منتج جديد', 'New product')}</button>}
              </div>
            </section>
          ))}
          {!only && !q && <button className="btn btn-soft btn-block" style={{ marginTop: '1.2rem' }} onClick={() => setSecEdit({ name: '', name_en: '' })}><ListPlus size={18} /> {tr('قسم جديد', 'New section')}</button>}
          {!rows.length && <Empty title={tr('مفيش نتايج', 'No results')} />}
        </div>
      ) : !rows.length ? <Empty title={tr('مفيش نتايج', 'No results')} /> : (
        <div className="table-wrap"><table className="table">
          <thead><tr><th></th><th>{tr('المنتج', 'Product')}</th><th>{tr('القسم', 'Section')}</th><th>{tr('السعر', 'Price')}</th><th>{tr('المخزون', 'Stock')}</th><th>{tr('متاح', 'Available')}</th><th></th></tr></thead>
          <tbody>{rows.map((p) => {
            const stock = p.inventory?.quantity;
            const nOpts = (p.product_option_groups ?? []).length;
            return (
              <tr key={p.id}>
                <td>{p.product_images?.[0] ? <img src={p.product_images[0].url} className="img-thumb" style={{ width: 48, height: 48 }} alt="" /> : <Package className="muted" />}</td>
                <td><b>{p.name}</b>{p.is_sponsored && <> <Badge tone="warn">{tr('ممول', 'Sponsored')}</Badge></>}
                  {nOpts > 0 && <><br /><Badge tone="info">{tr(`${nOpts} مجموعة اختيارات`, `${nOpts} option groups`)}</Badge></>}</td>
                <td><small>{secName(p.section_id) ?? '—'}</small></td>
                <td>{money(p.price, lang)}{p.compare_at_price && <><br /><del className="muted">{money(p.compare_at_price, lang)}</del></>}</td>
                <td>{stock == null ? <span className="muted">{tr('غير محدود', 'Untracked')}</span> : <Badge tone={stock === 0 ? 'danger' : stock <= (p.inventory?.low_stock_threshold ?? 3) ? 'warn' : 'ok'}>{stock}</Badge>}</td>
                <td><label className="check" style={{ margin: 0 }}><input type="checkbox" checked={p.is_available} disabled={busy === p.id} onChange={() => toggle(p)} /></label></td>
                <td><div className="row" style={{ gap: '.3rem' }}>
                  <button className="icon-btn" onClick={() => open(p)} aria-label={tr('تعديل', 'Edit')}><Pencil size={17} /></button>
                  <button className="icon-btn" style={{ color: 'var(--red)' }} onClick={() => remove(p)} aria-label={tr('حذف', 'Delete')}><Trash2 size={17} /></button></div></td>
              </tr>);
          })}</tbody>
        </table></div>
      )}

      {secEdit && <Modal open onClose={() => setSecEdit(null)} title={secEdit.id ? tr('تعديل قسم', 'Edit section') : tr('قسم جديد', 'New section')}
        footer={<button className="btn" disabled={busy === 'sec'} onClick={saveSection}>{tr('حفظ', 'Save')}</button>}>
        <label className="field"><span>{tr('اسم القسم', 'Section name')}</span><input className="input" autoFocus value={secEdit.name} maxLength={60} placeholder={tr('مثلاً: مشويات', 'e.g. Grills')} onChange={(e) => setSecEdit({ ...secEdit, name: e.target.value })} /></label>
        <label className="field"><span>{tr('الاسم بالإنجليزي (اختياري)', 'English name (optional)')}</span><input className="input" dir="ltr" value={secEdit.name_en} onChange={(e) => setSecEdit({ ...secEdit, name_en: e.target.value })} /></label>
      </Modal>}

      {edit && (
        <Modal open onClose={() => setEdit(null)} title={edit.id ? tr('تعديل منتج', 'Edit product') : tr('منتج جديد', 'New product')} wide
          footer={<><button className="btn btn-ghost" onClick={() => setEdit(null)}>{tr('إلغاء', 'Cancel')}</button><button className="btn" disabled={busy === 'save'} onClick={save}>{tr('حفظ', 'Save')}</button></>}>
          <div className="grid-2 stack-sm">
            <label className="field"><span>{tr('اسم المنتج', 'Name')} *</span><input className="input" value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} maxLength={120} /></label>
            <label className="field"><span>{tr('القسم في المنيو', 'Menu section')}</span>
              <select className="input" value={edit.section_id} onChange={(e) => setEdit({ ...edit, section_id: e.target.value })}>
                <option value="">{tr('— بدون قسم —', '— No section —')}</option>{(sections.data ?? []).map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
            <label className="field"><span>{edit.groups.some((g) => g.type === 'single' && g.required) ? tr('السعر الأساسي (أصغر حجم)', 'Base price (smallest size)') : tr('السعر (ج.م)', 'Price (EGP)')} *</span>
              <input className="input" type="number" min="0" step="0.25" value={edit.price} onChange={(e) => setEdit({ ...edit, price: e.target.value })} /></label>
            <label className="field"><span>{tr('السعر قبل الخصم (اختياري – للعروض)', 'Price before discount (optional)')}</span><input className="input" type="number" min="0" step="0.25" value={edit.compare_at_price} onChange={(e) => setEdit({ ...edit, compare_at_price: e.target.value })} /></label>
            <label className="field"><span>{tr('الوحدة', 'Unit')}</span>
              <select className="input" value={edit.unit} onChange={(e) => setEdit({ ...edit, unit: e.target.value })}>
                {[['piece', tr('قطعة', 'piece')], ['meal', tr('وجبة', 'meal')], ['kg', tr('كيلو', 'kg')], ['g', tr('جرام', 'g')], ['liter', tr('لتر', 'liter')], ['box', tr('علبة', 'box')], ['pack', tr('باكو', 'pack')], ['service', tr('خدمة', 'service')], ['hour', tr('ساعة', 'hour')]]
                  .map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>
            <label className="field"><span>{tr('الاسم بالإنجليزي', 'English name')}</span><input className="input" dir="ltr" value={edit.name_en} onChange={(e) => setEdit({ ...edit, name_en: e.target.value })} /></label>
          </div>
          <label className="check"><input type="checkbox" checked={edit.is_available} onChange={(e) => setEdit({ ...edit, is_available: e.target.checked })} />{tr('متاح للطلب', 'Available')}</label>
          <label className="field"><span>{tr('الوصف / المكونات', 'Description / ingredients')}</span><textarea className="input" value={edit.description} onChange={(e) => setEdit({ ...edit, description: e.target.value })} maxLength={2000} /></label>

          <div className="card" style={{ background: 'var(--soft)', boxShadow: 'none' }}>
            <div className="card-title"><h3><ListPlus size={17} /> {tr('الأحجام والإضافات', 'Sizes & add-ons')}</h3></div>
            {edit.groups.length === 0 && <p className="muted" style={{ marginTop: 0 }}>{tr('لو الصنف ليه أحجام (صغير/وسط/كبير) أو إضافات (جبنة، بطاطس...) ضيفها هنا. السعر النهائي بيتحسب تلقائياً.', 'Add sizes or extras; the final price is calculated automatically.')}</p>}
            {edit.groups.map((g, gi) => (
              <div key={gi} className="card" style={{ marginTop: gi ? '.7rem' : 0 }}>
                <div className="row" style={{ flexWrap: 'wrap', gap: '.5rem' }}>
                  <input className="input" style={{ flex: '1 1 160px' }} value={g.name} placeholder={tr('اسم المجموعة (الحجم / الإضافات)', 'Group name')} onChange={(e) => setGroup(gi, { name: e.target.value })} />
                  <select className="input" style={{ width: 'auto' }} value={g.type} onChange={(e) => setGroup(gi, { type: e.target.value as 'single' | 'multi' })}>
                    <option value="single">{tr('يختار واحد', 'Choose one')}</option><option value="multi">{tr('يختار أكتر من واحد', 'Choose many')}</option></select>
                  <label className="check" style={{ margin: 0 }}><input type="checkbox" checked={g.required} onChange={(e) => setGroup(gi, { required: e.target.checked })} />{tr('إجباري', 'Required')}</label>
                  {g.type === 'multi' && <input className="input" style={{ width: 90 }} type="number" min="1" value={g.max_select} placeholder={tr('أقصى', 'Max')} onChange={(e) => setGroup(gi, { max_select: e.target.value })} />}
                  <button className="icon-btn" style={{ color: 'var(--red)' }} onClick={() => setEdit({ ...edit, groups: edit.groups.filter((_, i) => i !== gi) })} aria-label={tr('حذف المجموعة', 'Remove group')}><Trash2 size={16} /></button>
                </div>
                {g.options.map((o, oi) => (
                  <div key={oi} className="row" style={{ flexWrap: 'nowrap', marginTop: '.4rem', gap: '.4rem' }}>
                    <input className="input" value={o.name} placeholder={tr('الاختيار', 'Option')} onChange={(e) => setOpt(gi, oi, { name: e.target.value })} />
                    <input className="input" style={{ width: 110 }} type="number" min="0" step="0.5" value={o.price_delta} title={tr('زيادة على السعر', 'Extra price')} onChange={(e) => setOpt(gi, oi, { price_delta: e.target.value })} />
                    <label className="check" style={{ margin: 0 }} title={tr('متاح', 'Available')}><input type="checkbox" checked={o.is_available} onChange={(e) => setOpt(gi, oi, { is_available: e.target.checked })} /></label>
                    <button className="icon-btn" onClick={() => setGroup(gi, { options: g.options.filter((_, i) => i !== oi) })} aria-label={tr('حذف', 'Remove')}><X size={15} /></button>
                  </div>))}
                <button className="btn btn-ghost btn-sm" style={{ marginTop: '.4rem' }} onClick={() => setGroup(gi, { options: [...g.options, { name: '', price_delta: '0', is_available: true }] })}><Plus size={14} /> {tr('اختيار', 'Option')}</button>
                <small className="muted" style={{ display: 'block' }}>{tr('الرقم = الزيادة على السعر الأساسي (0 = نفس السعر)', 'Number = extra over the base price (0 = same price)')}</small>
              </div>
            ))}
            <div className="row" style={{ marginTop: '.7rem' }}>
              <button className="btn btn-soft btn-sm" onClick={() => setEdit({ ...edit, groups: [...edit.groups, SIZE_TEMPLATE(tr)] })}><Plus size={14} /> {tr('أحجام', 'Sizes')}</button>
              <button className="btn btn-soft btn-sm" onClick={() => setEdit({ ...edit, groups: [...edit.groups, EXTRAS_TEMPLATE(tr)] })}><Plus size={14} /> {tr('إضافات', 'Extras')}</button>
              <button className="btn btn-ghost btn-sm" onClick={() => setEdit({ ...edit, groups: [...edit.groups, { name: '', type: 'single', required: false, max_select: '', options: [{ name: '', price_delta: '0', is_available: true }] }] })}><Plus size={14} /> {tr('مجموعة فاضية', 'Empty group')}</button>
            </div>
          </div>

          <label className="check"><input type="checkbox" checked={edit.track} onChange={(e) => setEdit({ ...edit, track: e.target.checked })} />{tr('تتبع المخزون (الكمية بتقل تلقائياً مع كل طلب)', 'Track stock (auto-decreases with orders)')}</label>
          {edit.track && <div className="grid-2">
            <label className="field"><span>{tr('الكمية المتاحة', 'Quantity')}</span><input className="input" type="number" min="0" value={edit.quantity} onChange={(e) => setEdit({ ...edit, quantity: e.target.value })} /></label>
            <label className="field"><span>{tr('تنبيه لما يوصل', 'Low stock at')}</span><input className="input" type="number" min="0" value={edit.low} onChange={(e) => setEdit({ ...edit, low: e.target.value })} /></label>
          </div>}
          <span className="label">{tr('صور المنتج (حتى 4)', 'Images (up to 4)')}</span>
          <ImageUpload value={edit.images} onChange={(images) => setEdit({ ...edit, images })} max={4} folder="products" />
        </Modal>
      )}
    </div>
  );
}
