import { useState } from 'react';
import { useNavigate, Navigate } from 'react-router-dom';
import { rpc, supabase } from '../../lib/supabase';
import { useLang } from '../../lib/i18n';
import { useAuth } from '../../lib/auth';
import { useCategories } from '../../lib/data';
import { errorMessage, isValidEgMobile, normalizePhone, localPhone } from '../../lib/format';
import { defaultHours } from '../../lib/hours';
import type { WorkingHours } from '../../lib/types';
import { ErrorBox, useToast } from '../../components/ui';
import { LocationPicker } from '../../components/LocationPicker';
import { HoursEditor } from '../../components/HoursEditor';

export default function MerchantRegister() {
  const { tr, pick } = useLang();
  const { profile, hasRole, refresh, session, ready } = useAuth();
  const cats = useCategories() ?? [];
  const nav = useNavigate();
  const toast = useToast();
  const [f, setF] = useState({
    owner_name: profile?.full_name ?? '', owner_phone: localPhone(profile?.phone), commercial_register: '', tax_card: '',
    name: '', name_en: '', description: '', category_id: '', phone: localPhone(profile?.phone), whatsapp: '',
    city_id: '', neighborhood_id: '', address: '', lat: null as number | null, lng: null as number | null,
    offers_delivery: true, offers_pickup: true, delivery_fee: '10', min_order: '0', prep_minutes: '', backup_phone: '',
  });
  const [hours, setHours] = useState<WorkingHours>(defaultHours());
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [agree, setAgree] = useState(false);
  const set = (p: Partial<typeof f>) => setF({ ...f, ...p });

  if (ready && !session) return <Navigate to="/login?next=/merchant/register" replace />;
  if (hasRole('merchant')) return <Navigate to="/merchant" replace />;

  async function submit(e: React.FormEvent) {
    e.preventDefault(); setError(null);
    if (!isValidEgMobile(f.owner_phone) || !isValidEgMobile(f.phone)) { setError(tr('رقم الموبايل غير صحيح', 'Invalid phone number')); return; }
    if (!f.city_id) { setError(tr('حدد مكان المحل على الخريطة', 'Set the shop location')); return; }
    if (!f.category_id || !f.name.trim() || !f.address.trim()) { setError(tr('كمّل البيانات المطلوبة (*)', 'Fill required fields (*)')); return; }
    if (f.backup_phone && !isValidEgMobile(f.backup_phone)) { setError(tr('رقم الطوارئ غير صحيح', 'Invalid emergency number')); return; }
    if (!f.offers_delivery && !f.offers_pickup) { setError(tr('اختار التوصيل أو الاستلام على الأقل', 'Choose delivery or pickup')); return; }
    setBusy(true);
    try {
      const reg = await rpc<{ merchant_id: string; shop_id: string }>('register_merchant', {
        p_owner_name: f.owner_name, p_owner_phone: normalizePhone(f.owner_phone), p_commercial_register: f.commercial_register, p_tax_card: f.tax_card,
        p_shop: {
          name: f.name, name_en: f.name_en, description: f.description, category_id: Number(f.category_id),
          phone: normalizePhone(f.phone), whatsapp: f.whatsapp ? normalizePhone(f.whatsapp) : '',
          city_id: Number(f.city_id), neighborhood_id: f.neighborhood_id, address: f.address, lat: f.lat ?? '', lng: f.lng ?? '',
          working_hours: hours, offers_delivery: f.offers_delivery, offers_pickup: f.offers_pickup,
          delivery_fee: Number(f.delivery_fee || 0), min_order: Number(f.min_order || 0),
        },
      });
      // extra details saved right after registration (owner can edit them later in Store settings)
      if (f.backup_phone) await supabase.from('merchants').update({ backup_phone: normalizePhone(f.backup_phone) }).eq('id', reg.merchant_id);
      if (f.prep_minutes) await supabase.from('shops').update({ prep_minutes: Number(f.prep_minutes) }).eq('id', reg.shop_id);
      await refresh();
      toast(tr('تم إرسال طلب التسجيل! هنراجعه ونفعّل المحل قريب.', 'Registration sent! We will review it soon.'));
      nav('/merchant', { replace: true });
    } catch (err) { setError(errorMessage(err, tr)); } finally { setBusy(false); }
  }

  return (
    <div className="page page-narrow">
      <h1>{tr('سجّل محلك في سوق المنطقة', 'Register your shop')}</h1>
      <a className="btn btn-soft btn-sm" style={{ marginBottom: '.6rem' }} href={`${import.meta.env.BASE_URL}merchant-form.html`} target="_blank" rel="noopener">📄 {tr('استمارة التسجيل الورقية (طباعة / واتساب)', 'Printable registration form')}</a>{' '}
      <a className="btn btn-soft btn-sm" style={{ marginBottom: '.6rem' }} href={`${import.meta.env.BASE_URL}forms/restaurant-onboarding.pdf`} target="_blank" rel="noopener">🍽️ {tr('ملف تسجيل مطعم كامل (PDF)', 'Full restaurant onboarding file (PDF)')}</a>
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
            <label className="field"><span>{tr('رقم طوارئ بديل (اختياري – لفريق المتابعة بس)', 'Emergency number (optional, staff only)')}</span><input className="input" dir="ltr" value={f.backup_phone} onChange={(e) => set({ backup_phone: e.target.value })} placeholder="01xxxxxxxxx" /></label>
          </div>
          <label className="field"><span>{tr('وصف المحل', 'Description')}</span><textarea className="input" value={f.description} onChange={(e) => set({ description: e.target.value })} maxLength={1000} /></label>
          <span className="label">{tr('مكان المحل', 'Shop location')} *</span>
          <LocationPicker showMap addressLabel={tr('العنوان بالتفصيل *', 'Full address *')}
            value={{ city_id: f.city_id ? Number(f.city_id) : null, neighborhood_id: f.neighborhood_id ? Number(f.neighborhood_id) : null, lat: f.lat, lng: f.lng, address: f.address }}
            onChange={(v) => set({ city_id: v.city_id ? String(v.city_id) : '', neighborhood_id: v.neighborhood_id ? String(v.neighborhood_id) : '', lat: v.lat, lng: v.lng, address: v.address ?? '' })} />
        </div>
        <div className="card">
          <h3>{tr('التوصيل والاستلام', 'Delivery & pickup')}</h3>
          <label className="check"><input type="checkbox" checked={f.offers_delivery} onChange={(e) => set({ offers_delivery: e.target.checked })} />{tr('بوصّل الطلبات (بنفسي)', 'I deliver orders myself')}</label>
          <label className="check"><input type="checkbox" checked={f.offers_pickup} onChange={(e) => set({ offers_pickup: e.target.checked })} />{tr('العميل يقدر يستلم من المحل', 'Customers can pick up')}</label>
          <div className="grid-2">
            <label className="field"><span>{tr('رسوم التوصيل (ج.م)', 'Delivery fee (EGP)')}</span><input className="input" type="number" min="0" step="0.5" value={f.delivery_fee} onChange={(e) => set({ delivery_fee: e.target.value })} /></label>
            <label className="field"><span>{tr('الحد الأدنى للطلب (ج.م)', 'Minimum order (EGP)')}</span><input className="input" type="number" min="0" step="1" value={f.min_order} onChange={(e) => set({ min_order: e.target.value })} /></label>
            <label className="field"><span>{tr('وقت التجهيز المعتاد (دقيقة)', 'Usual prep time (min)')}</span><input className="input" type="number" min="5" max="240" value={f.prep_minutes} onChange={(e) => set({ prep_minutes: e.target.value })} placeholder={tr('مثلاً 20', 'e.g. 20')} /></label>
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
