import { useState } from 'react';
import { supabase, must } from '../../lib/supabase';
import { useLang } from '../../lib/i18n';
import { useCategories } from '../../lib/data';
import { localPhone, normalizePhone, isValidEgMobile } from '../../lib/format';
import { useAction } from '../../components/ui';
import { ImageUpload } from '../../components/ImageUpload';
import { LocationPicker } from '../../components/LocationPicker';
import { HoursEditor } from '../../components/HoursEditor';
import { useMerchant } from './MerchantApp';

export default function StoreSettings() {
  const { tr, pick } = useLang();
  const { shop, merchant, reloadShop } = useMerchant();
  const cats = useCategories() ?? [];
  const { busy, run } = useAction();
  const [f, setF] = useState({
    name: shop.name, name_en: shop.name_en ?? '', description: shop.description ?? '', category_id: shop.category_id,
    phone: localPhone(shop.phone), whatsapp: localPhone(shop.whatsapp), city_id: shop.city_id, neighborhood_id: shop.neighborhood_id as number | null, address: shop.address,
    lat: shop.lat, lng: shop.lng, offers_delivery: shop.offers_delivery, offers_pickup: shop.offers_pickup,
    delivery_fee: String(shop.delivery_fee), base_km: String(shop.delivery_base_km ?? 2), per_km: shop.delivery_per_km ? String(shop.delivery_per_km) : '', min_order: String(shop.min_order), delivery_radius_km: String(shop.delivery_radius_km),
    logo: shop.logo_url ? [shop.logo_url] : [], cover: shop.cover_url ? [shop.cover_url] : [], gallery: shop.gallery ?? [],
    working_hours: shop.working_hours ?? {},
    prep_minutes: shop.prep_minutes ? String(shop.prep_minutes) : '', backup_phone: localPhone((merchant as { backup_phone?: string | null }).backup_phone ?? ''),
  });
  const set = (p: Partial<typeof f>) => setF({ ...f, ...p });

  const save = () => run('save', async () => {
    if (!isValidEgMobile(f.phone)) throw new Error(tr('رقم التليفون غير صحيح', 'Invalid phone'));
    if (!f.offers_delivery && !f.offers_pickup) throw new Error(tr('اختار التوصيل أو الاستلام', 'Choose delivery or pickup'));
    if (f.backup_phone && !isValidEgMobile(f.backup_phone)) throw new Error(tr('رقم الطوارئ غير صحيح', 'Invalid emergency number'));
    must(await supabase.from('merchants').update({ backup_phone: f.backup_phone ? normalizePhone(f.backup_phone) : null }).eq('id', merchant.id));
    must(await supabase.from('shops').update({
      name: f.name.trim(), name_en: f.name_en.trim() || null, description: f.description.trim() || null, category_id: Number(f.category_id),
      phone: normalizePhone(f.phone), whatsapp: f.whatsapp ? normalizePhone(f.whatsapp) : null,
      city_id: f.city_id, neighborhood_id: f.neighborhood_id, address: f.address.trim(), lat: f.lat, lng: f.lng,
      offers_delivery: f.offers_delivery, offers_pickup: f.offers_pickup, delivery_fee: Number(f.delivery_fee || 0), delivery_base_km: Math.max(0, Number(f.base_km || 0)), delivery_per_km: Math.max(0, Number(f.per_km || 0)), min_order: Number(f.min_order || 0),
      delivery_radius_km: Number(f.delivery_radius_km || 5), logo_url: f.logo[0] ?? null, cover_url: f.cover[0] ?? null, gallery: f.gallery,
      working_hours: f.working_hours, prep_minutes: f.prep_minutes ? Number(f.prep_minutes) : null,
    }).eq('id', shop.id));
    await reloadShop();
  }, tr('تم حفظ بيانات المحل', 'Store saved'));

  return (
    <div>
      <div className="card" style={{ marginTop: 0 }}>
        <h3>{tr('الهوية والصور', 'Branding & images')}</h3>
        <div className="grid-3">
          <div><span className="label">{tr('اللوجو', 'Logo')}</span><ImageUpload value={f.logo} onChange={(logo) => set({ logo })} folder="shop" /></div>
          <div><span className="label">{tr('صورة الغلاف', 'Cover')}</span><ImageUpload value={f.cover} onChange={(cover) => set({ cover })} folder="shop" wide /></div>
        </div>
        <span className="label">{tr('صور المحل (حتى 6)', 'Gallery (up to 6)')}</span>
        <ImageUpload value={f.gallery} onChange={(gallery) => set({ gallery })} max={6} folder="shop" />
        <small className="muted">{tr('دوس على أي صورة علشان تفتحها كبيرة. متنساش تدوس "حفظ" تحت بعد ما ترفع.', 'Tap a photo to open it. Remember to press Save below after uploading.')}</small>
      </div>
      <div className="card">
        <h3>{tr('البيانات الأساسية', 'Basic info')}</h3>
        <div className="grid-2 stack-sm">
          <label className="field"><span>{tr('اسم المحل', 'Name')}</span><input className="input" value={f.name} onChange={(e) => set({ name: e.target.value })} /></label>
          <label className="field"><span>{tr('الاسم بالإنجليزي', 'English name')}</span><input className="input" dir="ltr" value={f.name_en} onChange={(e) => set({ name_en: e.target.value })} /></label>
          <label className="field"><span>{tr('القسم', 'Category')}</span><select className="input" value={f.category_id} onChange={(e) => set({ category_id: Number(e.target.value) })}>{cats.map((c) => <option key={c.id} value={c.id}>{pick(c)}</option>)}</select></label>
          <label className="field"><span>{tr('تليفون الطلبات', 'Orders phone')}</span><input className="input" dir="ltr" value={f.phone} onChange={(e) => set({ phone: e.target.value })} /></label>
          <label className="field"><span>{tr('واتساب', 'WhatsApp')}</span><input className="input" dir="ltr" value={f.whatsapp} onChange={(e) => set({ whatsapp: e.target.value })} /></label>
          <label className="field"><span>{tr('رقم طوارئ بديل (لفريق المتابعة بس)', 'Emergency number (staff only)')}</span><input className="input" dir="ltr" value={f.backup_phone} onChange={(e) => set({ backup_phone: e.target.value })} placeholder="01xxxxxxxxx" /></label>
          <label className="field"><span>{tr('وقت التجهيز المعتاد (دقيقة)', 'Usual preparation time (min)')}</span><input className="input" type="number" min="5" max="240" value={f.prep_minutes} onChange={(e) => set({ prep_minutes: e.target.value })} placeholder={tr('مثلاً 20', 'e.g. 20')} /></label>
        </div>
        <label className="field"><span>{tr('الوصف', 'Description')}</span><textarea className="input" value={f.description} onChange={(e) => set({ description: e.target.value })} maxLength={1000} /></label>
        <span className="label">{tr('مكان المحل', 'Shop location')}</span>
        <LocationPicker showMap addressLabel={tr('العنوان', 'Address')}
          value={{ city_id: f.city_id, neighborhood_id: f.neighborhood_id, lat: f.lat, lng: f.lng, address: f.address }}
          onChange={(v) => set({ city_id: v.city_id ?? f.city_id, neighborhood_id: v.neighborhood_id, lat: v.lat, lng: v.lng, address: v.address ?? '' })} />
      </div>
      <div className="card">
        <h3>{tr('التوصيل', 'Delivery')}</h3>
        <label className="check"><input type="checkbox" checked={f.offers_delivery} onChange={(e) => set({ offers_delivery: e.target.checked })} />{tr('بوصّل', 'I deliver')}</label>
        <label className="check"><input type="checkbox" checked={f.offers_pickup} onChange={(e) => set({ offers_pickup: e.target.checked })} />{tr('استلام من المحل', 'Pickup')}</label>
        <div className="grid-3">
          <label className="field"><span>{f.per_km ? tr(`رسوم التوصيل لأول ${f.base_km || 0} كم`, `Fee for the first ${f.base_km || 0} km`) : tr('رسوم التوصيل', 'Delivery fee')}</span><input className="input" type="number" min="0" value={f.delivery_fee} onChange={(e) => set({ delivery_fee: e.target.value })} /></label>
          <label className="field"><span>{tr('الحد الأدنى', 'Minimum order')}</span><input className="input" type="number" min="0" value={f.min_order} onChange={(e) => set({ min_order: e.target.value })} /></label>
          <label className="field"><span>{tr('نطاق التوصيل (كم)', 'Radius (km)')}</span><input className="input" type="number" min="0.5" step="0.5" value={f.delivery_radius_km} onChange={(e) => set({ delivery_radius_km: e.target.value })} /></label>
        </div>
        <div className="dist-fee">
          <b>📏 {tr('سعر التوصيل على حسب المسافة', 'Delivery fee by distance')}</b>
          <div className="grid-2">
            <label className="field"><span>{tr('السعر الأساسي بيغطي أول (كم)', 'Base fee covers the first (km)')}</span><input className="input" type="number" min="0" step="0.5" value={f.base_km} onChange={(e) => set({ base_km: e.target.value })} /></label>
            <label className="field"><span>{tr('كل كيلو زيادة (ج.م)', 'Each extra km (EGP)')}</span><input className="input" type="number" min="0" step="0.5" value={f.per_km} onChange={(e) => set({ per_km: e.target.value })} placeholder={tr('0 = سعر ثابت', '0 = flat fee')} /></label>
          </div>
          {Number(f.per_km) > 0 ? (
            <small className="muted">{tr('أمثلة:', 'Examples:')} {[1, 3, 5, 8].map((km) => `${km} ${tr('كم', 'km')} = ${Number(f.delivery_fee || 0) + Number(f.per_km) * Math.ceil(Math.max(0, km - Number(f.base_km || 0)))} ${tr('ج', 'EGP')}`).join(' • ')}
              <br />{tr('المسافة بتتحسب بالطريق الفعلي على الخريطة من مكان المحل لمكان العميل. لازم تكون محدد مكان المحل.', 'Distance is the actual road route from your shop pin to the customer pin, so set your shop location.')}</small>
          ) : <small className="muted">{tr('سايبها فاضية = كل العملاء بيدفعوا نفس رسوم التوصيل. اكتب سعر الكيلو لو عايز البعيد يدفع أكتر.', 'Empty = everyone pays the same fee. Set a price per km to charge more for far orders.')}</small>}
          {shop.delivery_mode === 'platform' && <div className="alert alert-info" style={{ marginTop: '.5rem', marginBottom: 0 }}>{tr('التوصيل عندك عن طريق طيارين سوق المنطقة، فالسعر بيتحدد من الإدارة.', 'Your deliveries are by platform couriers; the admin sets this price.')}</div>}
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
