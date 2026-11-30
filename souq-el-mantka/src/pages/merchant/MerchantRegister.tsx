import { useState } from 'react';
import { useNavigate, Navigate } from 'react-router-dom';
import { rpc } from '../../lib/supabase';
import { useLang } from '../../lib/i18n';
import { useAuth } from '../../lib/auth';
import { useCategories, useCities, useNeighborhoods } from '../../lib/data';
import { errorMessage, isValidEgMobile, normalizePhone, localPhone } from '../../lib/format';
import { defaultHours } from '../../lib/hours';
import type { WorkingHours } from '../../lib/types';
import { ErrorBox, useToast } from '../../components/ui';
import { MapPicker } from '../../components/MapPicker';
import { HoursEditor } from '../../components/HoursEditor';

export default function MerchantRegister() {
  const { tr, pick } = useLang();
  const { profile, hasRole, refresh, session, ready } = useAuth();
  const cats = useCategories() ?? [];
  const cities = useCities() ?? [];
  const hoods = useNeighborhoods() ?? [];
  const nav = useNavigate();
  const toast = useToast();
  const [f, setF] = useState({
    owner_name: profile?.full_name ?? '', owner_phone: localPhone(profile?.phone), commercial_register: '', tax_card: '',
    name: '', name_en: '', description: '', category_id: '', phone: localPhone(profile?.phone), whatsapp: '',
    city_id: '', neighborhood_id: '', address: '', lat: null as number | null, lng: null as number | null,
    offers_delivery: true, offers_pickup: true, delivery_fee: '10', min_order: '0',
  });
  const [hours, setHours] = useState<WorkingHours>(defaultHours());
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [agree, setAgree] = useState(false);
  const set = (p: Partial<typeof f>) => setF({ ...f, ...p });

  if (ready && !session) return <Navigate to="/login?next=/merchant/register" replace />;
  if (hasRole('merchant')) return <Navigate to="/merchant" replace />;
  const cityId = f.city_id || String(cities[0]?.id ?? '');

  async function submit(e: React.FormEvent) {
    e.preventDefault(); setError(null);
    if (!isValidEgMobile(f.owner_phone) || !isValidEgMobile(f.phone)) { setError(tr('رقم الموبايل غير صحيح', 'Invalid phone number')); return; }
    if (!f.category_id || !f.name.trim() || !f.address.trim()) { setError(tr('كمّل البيانات المطلوبة (*)', 'Fill required fields (*)')); return; }
    if (!f.offers_delivery && !f.offers_pickup) { setError(tr('اختار التوصيل أو الاستلام على الأقل', 'Choose delivery or pickup')); return; }
    setBusy(true);
    try {
      await rpc('register_merchant', {
        p_owner_name: f.owner_name, p_owner_phone: normalizePhone(f.owner_phone), p_commercial_register: f.commercial_register, p_tax_card: f.tax_card,
        p_shop: {
          name: f.name, name_en: f.name_en, description: f.description, category_id: Number(f.category_id),
          phone: normalizePhone(f.phone), whatsapp: f.whatsapp ? normalizePhone(f.whatsapp) : '',
          city_id: Number(cityId), neighborhood_id: f.neighborhood_id, address: f.address, lat: f.lat ?? '', lng: f.lng ?? '',
          working_hours: hours, offers_delivery: f.offers_delivery, offers_pickup: f.offers_pickup,
          delivery_fee: Number(f.delivery_fee || 0), min_order: Number(f.min_order || 0),
        },
      });
      await refresh();
      toast(tr('تم إرسال طلب التسجيل! هنراجعه ونفعّل المحل قريب.', 'Registration sent! We will review it soon.'));
      nav('/merchant', { replace: true });
    } catch (err) { setError(errorMessage(err, tr)); } finally { setBusy(false); }
  }

  return (
    <div className="page page-narrow">
      <h1>{tr('سجّل محلك في سوق المنطقة', 'Register your shop')}</h1>
      <p className="muted">{tr('بعد التسجيل فريقنا هيراجع البيانات ويفعّل المحل، وبعدها تقدر تضيف منتجاتك وتستقبل طلبات.', 'After review and approval you can add products and receive orders.')}</p>
      <form onSubmit={submit}>
        <div className="card">
          <h3>{tr('بيانات صاحب المحل', 'Owner details')}</h3>
          <div className="grid-2 stack-sm">
            <label className="field"><span>{tr('اسم صاحب المحل', 'Owner name')} *</span><input className="input" value={f.owner_name} onChange={(e) => set({ owner_name: e.target.value })} required /></label>
            <label className="field"><span>{tr('موبايل صاحب المحل', 'Owner mobile')} *</span><input className="input" dir="ltr" value={f.owner_phone} onChange={(e) => set({ owner_phone: e.target.value })} required /></label>
            <label className="field"><span>{tr('رقم السجل التجاري (اختياري)', 'Commercial register (optional)')}</span><input className="input" value={f.commercial_register} onChange={(e) => set({ commercial_register: e.target.value })} /></label>
            <label className="field"><span>{tr('البطاقة الضريبية (اختياري)', 'Tax card (optional)')}</span><input className="input" value={f.tax_card} onChange={(e) => set({ tax_card: e.target.value })} /></label>
          </div>
        </div>
        <div className="card">
          <h3>{tr('بيانات المحل', 'Shop details')}</h3>
          <div className="grid-2 stack-sm">
            <label className="field"><span>{tr('اسم المحل', 'Shop name')} *</span><input className="input" value={f.name} onChange={(e) => set({ name: e.target.value })} required maxLength={80} /></label>
            <label className="field"><span>{tr('الاسم بالإنجليزي (اختياري)', 'English name (optional)')}</span><input className="input" dir="ltr" value={f.name_en} onChange={(e) => set({ name_en: e.target.value })} /></label>
            <label className="field"><span>{tr('القسم', 'Category')} *</span>
              <select className="input" value={f.category_id} onChange={(e) => set({ category_id: e.target.value })} required>
                <option value="">{tr('اختار', 'Choose')}</option>{cats.map((c) => <option key={c.id} value={c.id}>{pick(c)}</option>)}</select></label>
            <label className="field"><span>{tr('تليفون المحل (للطلبات)', 'Shop phone (orders)')} *</span><input className="input" dir="ltr" value={f.phone} onChange={(e) => set({ phone: e.target.value })} required /></label>
            <label className="field"><span>{tr('واتساب (اختياري)', 'WhatsApp (optional)')}</span><input className="input" dir="ltr" value={f.whatsapp} onChange={(e) => set({ whatsapp: e.target.value })} /></label>
            <label className="field"><span>{tr('المدينة', 'City')} *</span>
              <select className="input" value={cityId} onChange={(e) => set({ city_id: e.target.value, neighborhood_id: '' })}>{cities.map((c) => <option key={c.id} value={c.id}>{pick(c)}</option>)}</select></label>
            <label className="field"><span>{tr('الحي', 'Neighborhood')}</span>
              <select className="input" value={f.neighborhood_id} onChange={(e) => set({ neighborhood_id: e.target.value })}>
                <option value="">—</option>{hoods.filter((h) => String(h.city_id) === cityId).map((h) => <option key={h.id} value={h.id}>{pick(h)}</option>)}</select></label>
          </div>
          <label className="field"><span>{tr('العنوان بالتفصيل', 'Full address')} *</span><input className="input" value={f.address} onChange={(e) => set({ address: e.target.value })} required /></label>
          <label className="field"><span>{tr('وصف المحل', 'Description')}</span><textarea className="input" value={f.description} onChange={(e) => set({ description: e.target.value })} maxLength={1000} /></label>
          <span className="label">{tr('مكان المحل على الخريطة', 'Shop location on map')}</span>
          <MapPicker lat={f.lat} lng={f.lng} onChange={(lat, lng) => set({ lat, lng })} />
        </div>
        <div className="card">
          <h3>{tr('التوصيل والاستلام', 'Delivery & pickup')}</h3>
          <label className="check"><input type="checkbox" checked={f.offers_delivery} onChange={(e) => set({ offers_delivery: e.target.checked })} />{tr('بوصّل الطلبات (بنفسي)', 'I deliver orders myself')}</label>
          <label className="check"><input type="checkbox" checked={f.offers_pickup} onChange={(e) => set({ offers_pickup: e.target.checked })} />{tr('العميل يقدر يستلم من المحل', 'Customers can pick up')}</label>
          <div className="grid-2">
            <label className="field"><span>{tr('رسوم التوصيل (ج.م)', 'Delivery fee (EGP)')}</span><input className="input" type="number" min="0" step="0.5" value={f.delivery_fee} onChange={(e) => set({ delivery_fee: e.target.value })} /></label>
            <label className="field"><span>{tr('الحد الأدنى للطلب (ج.م)', 'Minimum order (EGP)')}</span><input className="input" type="number" min="0" step="1" value={f.min_order} onChange={(e) => set({ min_order: e.target.value })} /></label>
          </div>
        </div>
        <div className="card">
          <h3>{tr('مواعيد العمل', 'Working hours')}</h3>
          <HoursEditor value={hours} onChange={setHours} />
        </div>
        <div className="card">
          <label className="check"><input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} />
            {tr('أتعهد بالرد على الطلبات بسرعة (خلال دقيقة) وأوافق إن فريق المتابعة يتصل بيا لو اتأخرت.', 'I commit to respond to orders quickly (within a minute) and agree to be called by the follow-up team if late.')}</label>
          <ErrorBox error={error} />
          <button className="btn btn-lg btn-block btn-orange" disabled={busy || !agree}>{busy ? '...' : tr('إرسال طلب التسجيل', 'Submit registration')}</button>
        </div>
      </form>
    </div>
  );
}
