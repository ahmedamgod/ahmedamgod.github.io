import { useState } from 'react';
import { supabase, must } from '../../lib/supabase';
import { useLang } from '../../lib/i18n';
import { useCategories, useNeighborhoods } from '../../lib/data';
import { localPhone, normalizePhone, isValidEgMobile } from '../../lib/format';
import { useAction } from '../../components/ui';
import { ImageUpload } from '../../components/ImageUpload';
import { MapPicker } from '../../components/MapPicker';
import { HoursEditor } from '../../components/HoursEditor';
import { useMerchant } from './MerchantApp';

export default function StoreSettings() {
  const { tr, pick } = useLang();
  const { shop, reloadShop } = useMerchant();
  const cats = useCategories() ?? [];
  const hoods = useNeighborhoods() ?? [];
  const { busy, run } = useAction();
  const [f, setF] = useState({
    name: shop.name, name_en: shop.name_en ?? '', description: shop.description ?? '', category_id: shop.category_id,
    phone: localPhone(shop.phone), whatsapp: localPhone(shop.whatsapp), neighborhood_id: shop.neighborhood_id ?? '', address: shop.address,
    lat: shop.lat, lng: shop.lng, offers_delivery: shop.offers_delivery, offers_pickup: shop.offers_pickup,
    delivery_fee: String(shop.delivery_fee), min_order: String(shop.min_order), delivery_radius_km: String(shop.delivery_radius_km),
    logo: shop.logo_url ? [shop.logo_url] : [], cover: shop.cover_url ? [shop.cover_url] : [], gallery: shop.gallery ?? [],
    working_hours: shop.working_hours ?? {},
  });
  const set = (p: Partial<typeof f>) => setF({ ...f, ...p });

  const save = () => run('save', async () => {
    if (!isValidEgMobile(f.phone)) throw new Error(tr('رقم التليفون غير صحيح', 'Invalid phone'));
    if (!f.offers_delivery && !f.offers_pickup) throw new Error(tr('اختار التوصيل أو الاستلام', 'Choose delivery or pickup'));
    must(await supabase.from('shops').update({
      name: f.name.trim(), name_en: f.name_en.trim() || null, description: f.description.trim() || null, category_id: Number(f.category_id),
      phone: normalizePhone(f.phone), whatsapp: f.whatsapp ? normalizePhone(f.whatsapp) : null,
      neighborhood_id: f.neighborhood_id ? Number(f.neighborhood_id) : null, address: f.address.trim(), lat: f.lat, lng: f.lng,
      offers_delivery: f.offers_delivery, offers_pickup: f.offers_pickup, delivery_fee: Number(f.delivery_fee || 0), min_order: Number(f.min_order || 0),
      delivery_radius_km: Number(f.delivery_radius_km || 5), logo_url: f.logo[0] ?? null, cover_url: f.cover[0] ?? null, gallery: f.gallery,
      working_hours: f.working_hours,
    }).eq('id', shop.id));
    await reloadShop();
  }, tr('تم حفظ بيانات المحل', 'Store saved'));

  return (
    <div>
      <div className="card" style={{ marginTop: 0 }}>
        <h3>{tr('الهوية والصور', 'Branding & images')}</h3>
        <div className="grid-3">
          <div><span className="label">{tr('اللوجو', 'Logo')}</span><ImageUpload value={f.logo} onChange={(logo) => set({ logo })} folder="shop" /></div>
          <div><span className="label">{tr('صورة الغلاف', 'Cover')}</span><ImageUpload value={f.cover} onChange={(cover) => set({ cover })} folder="shop" /></div>
        </div>
        <span className="label">{tr('صور المحل (حتى 6)', 'Gallery (up to 6)')}</span>
        <ImageUpload value={f.gallery} onChange={(gallery) => set({ gallery })} max={6} folder="shop" />
      </div>
      <div className="card">
        <h3>{tr('البيانات الأساسية', 'Basic info')}</h3>
        <div className="grid-2 stack-sm">
          <label className="field"><span>{tr('اسم المحل', 'Name')}</span><input className="input" value={f.name} onChange={(e) => set({ name: e.target.value })} /></label>
          <label className="field"><span>{tr('الاسم بالإنجليزي', 'English name')}</span><input className="input" dir="ltr" value={f.name_en} onChange={(e) => set({ name_en: e.target.value })} /></label>
          <label className="field"><span>{tr('القسم', 'Category')}</span><select className="input" value={f.category_id} onChange={(e) => set({ category_id: Number(e.target.value) })}>{cats.map((c) => <option key={c.id} value={c.id}>{pick(c)}</option>)}</select></label>
          <label className="field"><span>{tr('الحي', 'Neighborhood')}</span><select className="input" value={f.neighborhood_id} onChange={(e) => set({ neighborhood_id: e.target.value })}>
            <option value="">—</option>{hoods.filter((h) => h.city_id === shop.city_id).map((h) => <option key={h.id} value={h.id}>{pick(h)}</option>)}</select></label>
          <label className="field"><span>{tr('تليفون الطلبات', 'Orders phone')}</span><input className="input" dir="ltr" value={f.phone} onChange={(e) => set({ phone: e.target.value })} /></label>
          <label className="field"><span>{tr('واتساب', 'WhatsApp')}</span><input className="input" dir="ltr" value={f.whatsapp} onChange={(e) => set({ whatsapp: e.target.value })} /></label>
        </div>
        <label className="field"><span>{tr('العنوان', 'Address')}</span><input className="input" value={f.address} onChange={(e) => set({ address: e.target.value })} /></label>
        <label className="field"><span>{tr('الوصف', 'Description')}</span><textarea className="input" value={f.description} onChange={(e) => set({ description: e.target.value })} maxLength={1000} /></label>
        <MapPicker lat={f.lat} lng={f.lng} onChange={(lat, lng) => set({ lat, lng })} />
      </div>
      <div className="card">
        <h3>{tr('التوصيل', 'Delivery')}</h3>
        <label className="check"><input type="checkbox" checked={f.offers_delivery} onChange={(e) => set({ offers_delivery: e.target.checked })} />{tr('بوصّل', 'I deliver')}</label>
        <label className="check"><input type="checkbox" checked={f.offers_pickup} onChange={(e) => set({ offers_pickup: e.target.checked })} />{tr('استلام من المحل', 'Pickup')}</label>
        <div className="grid-3">
          <label className="field"><span>{tr('رسوم التوصيل', 'Delivery fee')}</span><input className="input" type="number" min="0" value={f.delivery_fee} onChange={(e) => set({ delivery_fee: e.target.value })} /></label>
          <label className="field"><span>{tr('الحد الأدنى', 'Minimum order')}</span><input className="input" type="number" min="0" value={f.min_order} onChange={(e) => set({ min_order: e.target.value })} /></label>
          <label className="field"><span>{tr('نطاق التوصيل (كم)', 'Radius (km)')}</span><input className="input" type="number" min="0.5" step="0.5" value={f.delivery_radius_km} onChange={(e) => set({ delivery_radius_km: e.target.value })} /></label>
        </div>
      </div>
      <div className="card">
        <h3>{tr('مواعيد العمل', 'Working hours')}</h3>
        <HoursEditor value={f.working_hours} onChange={(working_hours) => set({ working_hours })} />
      </div>
      <button className="btn btn-lg btn-block" style={{ marginTop: '1rem' }} disabled={busy === 'save'} onClick={save}>{tr('حفظ كل التعديلات', 'Save all changes')}</button>
    </div>
  );
}
