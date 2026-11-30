import { useState } from 'react';
import { Plus, Pencil, Trash2, Package } from 'lucide-react';
import { supabase, must } from '../../lib/supabase';
import { useLang } from '../../lib/i18n';
import { useQuery } from '../../lib/data';
import { money } from '../../lib/format';
import type { Product } from '../../lib/types';
import { Badge, Empty, Modal, Spinner, useAction } from '../../components/ui';
import { ImageUpload } from '../../components/ImageUpload';
import { useMerchant } from './MerchantApp';

const blank = { id: '', name: '', name_en: '', description: '', price: '', compare_at_price: '', unit: 'piece', is_available: true,
  track: false, quantity: '0', low: '3', images: [] as string[] };

export default function Products() {
  const { tr, lang } = useLang();
  const { shop } = useMerchant();
  const [edit, setEdit] = useState<typeof blank | null>(null);
  const [q, setQ] = useState('');
  const { busy, run } = useAction();
  const list = useQuery(async () => must(await supabase.from('products')
    .select('*, product_images(id,url,sort_order), inventory(quantity,low_stock_threshold)')
    .eq('shop_id', shop.id).eq('is_deleted', false).order('sort_order').order('created_at', { ascending: false })) as Product[], [shop.id]);

  function open(p?: Product) {
    setEdit(p ? {
      id: p.id, name: p.name, name_en: p.name_en ?? '', description: p.description ?? '', price: String(p.price),
      compare_at_price: p.compare_at_price ? String(p.compare_at_price) : '', unit: p.unit, is_available: p.is_available,
      track: p.inventory?.quantity != null, quantity: String(p.inventory?.quantity ?? 0), low: String(p.inventory?.low_stock_threshold ?? 3),
      images: (p.product_images ?? []).sort((a, b) => a.sort_order - b.sort_order).map((i) => i.url),
    } : { ...blank });
  }

  async function save() {
    const e = edit!;
    const ok = await run('save', async () => {
      const row = {
        shop_id: shop.id, name: e.name.trim(), name_en: e.name_en.trim() || null, description: e.description.trim() || null,
        price: Number(e.price), compare_at_price: e.compare_at_price ? Number(e.compare_at_price) : null, unit: e.unit || 'piece', is_available: e.is_available,
      };
      if (!row.name || !(row.price >= 0) || e.price === '') throw new Error(tr('الاسم والسعر مطلوبين', 'Name and price are required'));
      let id = e.id;
      if (id) must(await supabase.from('products').update(row).eq('id', id));
      else id = (must(await supabase.from('products').insert(row).select('id').single()) as { id: string }).id;
      must(await supabase.from('inventory').update({ quantity: e.track ? Math.max(0, parseInt(e.quantity || '0')) : null, low_stock_threshold: parseInt(e.low || '3') }).eq('product_id', id));
      must(await supabase.from('product_images').delete().eq('product_id', id));
      if (e.images.length) must(await supabase.from('product_images').insert(e.images.map((url, i) => ({ product_id: id, url, sort_order: i }))));
    }, tr('تم الحفظ', 'Saved'));
    if (ok) { setEdit(null); list.reload(true); }
  }

  const toggle = (p: Product) => run(p.id, async () => { must(await supabase.from('products').update({ is_available: !p.is_available }).eq('id', p.id)); list.reload(true); });
  const remove = (p: Product) => { if (confirm(tr(`حذف "${p.name}"؟`, `Delete "${p.name}"?`))) run(p.id, async () => { must(await supabase.from('products').update({ is_deleted: true }).eq('id', p.id)); list.reload(true); }, tr('تم الحذف', 'Deleted')); };
  const rows = (list.data ?? []).filter((p) => !q || p.name.includes(q));

  return (
    <div>
      <div className="row-between" style={{ marginBottom: '1rem' }}>
        <input className="input" style={{ maxWidth: 320 }} value={q} onChange={(e) => setQ(e.target.value)} placeholder={tr('بحث في منتجاتك', 'Search products')} />
        <button className="btn" onClick={() => open()}><Plus size={18} /> {tr('منتج جديد', 'New product')}</button>
      </div>
      {list.loading ? <Spinner /> : !rows.length ? <Empty icon={<Package size={32} />} title={tr('مفيش منتجات', 'No products')} action={<button className="btn" onClick={() => open()}>{tr('أضف أول منتج', 'Add first product')}</button>} /> : (
        <div className="table-wrap"><table className="table">
          <thead><tr><th></th><th>{tr('المنتج', 'Product')}</th><th>{tr('السعر', 'Price')}</th><th>{tr('المخزون', 'Stock')}</th><th>{tr('متاح', 'Available')}</th><th></th></tr></thead>
          <tbody>{rows.map((p) => {
            const stock = p.inventory?.quantity;
            return (
              <tr key={p.id}>
                <td>{p.product_images?.[0] ? <img src={p.product_images[0].url} className="img-thumb" style={{ width: 48, height: 48 }} alt="" /> : <Package className="muted" />}</td>
                <td><b>{p.name}</b>{p.is_sponsored && <> <Badge tone="warn">{tr('ممول', 'Sponsored')}</Badge></>}<br /><small className="muted">{p.unit}</small></td>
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

      {edit && (
        <Modal open onClose={() => setEdit(null)} title={edit.id ? tr('تعديل منتج', 'Edit product') : tr('منتج جديد', 'New product')} wide
          footer={<><button className="btn btn-ghost" onClick={() => setEdit(null)}>{tr('إلغاء', 'Cancel')}</button><button className="btn" disabled={busy === 'save'} onClick={save}>{tr('حفظ', 'Save')}</button></>}>
          <div className="grid-2 stack-sm">
            <label className="field"><span>{tr('اسم المنتج', 'Name')} *</span><input className="input" value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} maxLength={120} /></label>
            <label className="field"><span>{tr('الاسم بالإنجليزي', 'English name')}</span><input className="input" dir="ltr" value={edit.name_en} onChange={(e) => setEdit({ ...edit, name_en: e.target.value })} /></label>
            <label className="field"><span>{tr('السعر (ج.م)', 'Price (EGP)')} *</span><input className="input" type="number" min="0" step="0.25" value={edit.price} onChange={(e) => setEdit({ ...edit, price: e.target.value })} /></label>
            <label className="field"><span>{tr('السعر قبل الخصم (اختياري – للعروض)', 'Price before discount (optional)')}</span><input className="input" type="number" min="0" step="0.25" value={edit.compare_at_price} onChange={(e) => setEdit({ ...edit, compare_at_price: e.target.value })} /></label>
            <label className="field"><span>{tr('الوحدة', 'Unit')}</span>
              <select className="input" value={edit.unit} onChange={(e) => setEdit({ ...edit, unit: e.target.value })}>
                {[['piece', tr('قطعة', 'piece')], ['kg', tr('كيلو', 'kg')], ['g', tr('جرام', 'g')], ['liter', tr('لتر', 'liter')], ['box', tr('علبة', 'box')], ['pack', tr('باكو', 'pack')], ['meal', tr('وجبة', 'meal')], ['service', tr('خدمة', 'service')], ['hour', tr('ساعة', 'hour')]]
                  .map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>
            <div className="field"><span>&nbsp;</span><label className="check"><input type="checkbox" checked={edit.is_available} onChange={(e) => setEdit({ ...edit, is_available: e.target.checked })} />{tr('متاح للطلب', 'Available')}</label></div>
          </div>
          <label className="field"><span>{tr('الوصف', 'Description')}</span><textarea className="input" value={edit.description} onChange={(e) => setEdit({ ...edit, description: e.target.value })} maxLength={2000} /></label>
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
