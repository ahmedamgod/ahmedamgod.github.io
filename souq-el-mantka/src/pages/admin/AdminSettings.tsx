import { useEffect, useState } from 'react';
import { supabase, must, rpc } from '../../lib/supabase';
import { useLang } from '../../lib/i18n';
import { invalidate, useQuery } from '../../lib/data';
import { Spinner, useAction } from '../../components/ui';

type S = Record<string, any>;

export default function AdminSettings() {
  const { tr, lang } = useLang();
  const { busy, run } = useAction();
  const q = useQuery(async () => Object.fromEntries((must(await supabase.from('app_settings').select('key,value')) as { key: string; value: S }[]).map((r) => [r.key, r.value])) as Record<string, S>, []);
  const [s, setS] = useState<Record<string, S> | null>(null);
  useEffect(() => { if (q.data) setS(structuredClone(q.data)); }, [q.data]);
  if (!s) return <Spinner />;
  const set = (key: string, field: string, value: unknown) => setS({ ...s, [key]: { ...s[key], [field]: value } });
  const save = (key: string) => run(key, async () => { await rpc('admin_update_setting', { p_key: key, p_value: s[key] }); invalidate('timers'); invalidate(`setting:${key}`); q.reload(true); }, tr('تم الحفظ', 'Saved'));
  const numField = (key: string, field: string, label: string, step = 1) => (
    <label className="field"><span>{label}</span><input className="input" type="number" step={step} value={s[key]?.[field] ?? ''} onChange={(e) => set(key, field, Number(e.target.value))} /></label>);
  const boolField = (key: string, field: string, label: string, disabled = false) => (
    <label className="check"><input type="checkbox" disabled={disabled} checked={!!s[key]?.[field]} onChange={(e) => set(key, field, e.target.checked)} />{label}</label>);

  return (
    <div>
      <div className="card" style={{ marginTop: 0 }}>
        <h3>{tr('قواعد متابعة الطلبات والتصعيد', 'Order follow-up & escalation rules')}</h3>
        <p className="muted">{tr('بيتنفذوا على السيرفر (pg_cron) بغض النظر عن أي متصفح مفتوح.', 'Executed on the server (pg_cron) regardless of any open browser.')}</p>
        <div className="grid-2 stack-sm">
          {numField('order_timers', 'reminder_seconds', tr('تذكير التاجر بعد (ثانية)', 'Merchant reminder after (s)'))}
          {numField('order_timers', 'escalation_seconds', tr('التصعيد لخدمة العملاء بعد (ثانية)', 'Escalate to customer service after (s)'))}
          {numField('order_timers', 'supervisor_seconds', tr('تنبيه المشرف بعد (ثانية)', 'Notify supervisor after (s)'))}
          {numField('order_timers', 'lock_minutes', tr('مدة قفل الطلب على الموظف (دقيقة)', 'Employee lock duration (min)'))}
        </div>
        <button className="btn" disabled={busy === 'order_timers'} onClick={() => save('order_timers')}>{tr('حفظ', 'Save')}</button>
      </div>
      <div className="card">
        <h3>{tr('العمولة', 'Commission')}</h3>
        {boolField('commission', 'enabled', tr('تفعيل العمولة على الطلبات المكتملة', 'Enable commission on completed orders'))}
        <label className="field"><span>{tr('النسبة الافتراضية %', 'Default rate %')}</span>
          <input className="input" type="number" step="0.5" min="0" max="100" value={Math.round((s.commission?.default_rate ?? 0) * 1000) / 10} onChange={(e) => set('commission', 'default_rate', Number(e.target.value) / 100)} /></label>
        <small className="muted">{tr('ممكن تحدد نسبة مختلفة لكل محل من صفحة المحلات. النسبة بتتثبت على الطلب وقت إنشائه.', 'Per-shop overrides are set in Shops. The rate is fixed on each order at creation.')}</small><br />
        <button className="btn" disabled={busy === 'commission'} onClick={() => save('commission')}>{tr('حفظ', 'Save')}</button>
      </div>
      <div className="card">
        <h3>🛵 {tr('دليفري سوق المنطقة', 'Platform delivery')}</h3>
        <p className="muted">{tr('للمحلات اللي شغالة بدليفري المنصة: العميل بيدفع رسوم التوصيل دي، والطيار بياخد أجرته من كل أوردر.', 'For shops on platform delivery: the customer pays this fee and the courier earns their pay per order.')}</p>
        <div className="grid-3">
          {numField('delivery', 'platform_fee', tr('رسوم التوصيل على العميل (ج.م)', 'Customer delivery fee (EGP)'))}
          {numField('delivery', 'courier_pay', tr('أجرة الطيار لكل أوردر (ج.م)', 'Courier pay per order (EGP)'))}
          {numField('delivery', 'refusal_limit', tr('عدد مرات الرفض قبل الدفع المسبق', 'Refusals before prepayment'))}
        </div>
        <b style={{ display: 'block', margin: '.4rem 0' }}>📏 {tr('على حسب المسافة', 'By distance')}</b>
        <div className="grid-3">
          {numField('delivery', 'base_km', tr('الرسوم الأساسية بتغطي أول (كم)', 'Base fee covers the first (km)'))}
          {numField('delivery', 'per_km', tr('العميل: كل كيلو زيادة (ج.م)', 'Customer: each extra km (EGP)'))}
          {numField('delivery', 'courier_per_km', tr('الطيار: كل كيلو زيادة (ج.م)', 'Courier: each extra km (EGP)'))}
        </div>
        <small className="muted" style={{ display: 'block', marginBottom: '.6rem' }}>{tr('0 = سعر ثابت. المسافة = الطريق الفعلي على الخريطة من المحل للعميل. أمثلة للعميل:', '0 = flat. Distance = actual road route from shop to customer. Customer examples:')}{' '}
          {[1, 3, 5, 8].map((km) => `${km} ${tr('كم', 'km')} = ${Number(s.delivery?.platform_fee ?? 0) + Number(s.delivery?.per_km ?? 0) * Math.ceil(Math.max(0, km - Number(s.delivery?.base_km ?? 2)))}`).join(' • ')}</small>
        <div className="grid-2">
          <label className="field"><span>{tr('رقم / عنوان InstaPay للدفع المسبق', 'InstaPay for prepayment')}</span><input className="input" dir="ltr" value={(s.delivery?.prepay_instapay as string) ?? ''} onChange={(e) => set('delivery', 'prepay_instapay', e.target.value)} /></label>
          <label className="field"><span>{tr('رقم محفظة (فودافون كاش…)', 'Wallet number')}</span><input className="input" dir="ltr" value={(s.delivery?.prepay_wallet as string) ?? ''} onChange={(e) => set('delivery', 'prepay_wallet', e.target.value)} /></label>
        </div>
        {(() => {
          const r = s.routing as { ok?: boolean; sample_km?: number | null; straight_km?: number; checked_at?: string } | undefined;
          return (
            <div className={`alert ${r?.ok ? 'alert-ok' : 'alert-warn'}`} style={{ marginBottom: '.6rem', display: 'flex', gap: '.6rem', alignItems: 'center', flexWrap: 'wrap' }}>
              <div style={{ flex: 1 }}>
                <b>{r?.ok ? tr('✓ حساب المسافة بالطريق شغال', '✓ Road distance service is working') : tr('⚠️ خدمة حساب المسافة بالطريق مش شغالة دلوقتي', '⚠️ Road distance service is not working right now')}</b>
                <div style={{ fontSize: '.85rem' }}>
                  {r?.ok ? tr(`تجربة: ${r.sample_km} كم بالطريق (خط مستقيم ${r.straight_km} كم).`, `Test: ${r.sample_km} km by road (${r.straight_km} km straight).`)
                    : tr('لحد ما ترجع، المسافة بتتحسب خط مستقيم بين المحل والعميل والعميل بيشوف ده مكتوب.', 'Until it is back, the straight line between the pins is used and shown as such.')}
                  {r?.checked_at && <> {tr('آخر اختبار:', 'Last check:')} {new Date(r.checked_at).toLocaleString(lang === 'ar' ? 'ar-EG' : 'en-GB')}</>}
                </div>
              </div>
              <button className="btn btn-sm btn-ghost" disabled={busy === 'routing'} onClick={() => run('routing', async () => { await rpc('admin_check_routing'); q.reload(true); })}>{tr('اختبر دلوقتي', 'Test now')}</button>
            </div>);
        })()}
        <button className="btn" disabled={busy === 'delivery'} onClick={() => save('delivery')}>{tr('حفظ', 'Save')}</button>
      </div>
      <div className="card">
        <h3>{tr('الطلبات', 'Orders')}</h3>
        {numField('orders', 'max_open_per_customer', tr('أقصى عدد طلبات غير مؤكدة للعميل في نفس الوقت', 'Max simultaneous unconfirmed orders per customer'))}
        <button className="btn" disabled={busy === 'orders'} onClick={() => save('orders')}>{tr('حفظ', 'Save')}</button>
      </div>
      <div className="card">
        <h3>{tr('الإشعارات', 'Notifications')}</h3>
        {boolField('notifications', 'merchant_sound', tr('صوت تنبيه للتاجر مع الطلبات الجديدة', 'Alert sound for merchants on new orders'))}
        {boolField('notifications', 'browser_notifications', tr('إشعارات المتصفح', 'Browser notifications'))}
        {boolField('notifications', 'sms_enabled', tr('رسائل SMS (تحتاج مزود SMS – غير متصل)', 'SMS (requires an SMS provider – not connected)'), true)}
        {boolField('notifications', 'push_enabled', tr('Push عبر Firebase (يحتاج إعداد FCM – غير متصل)', 'Push via Firebase (requires FCM setup – not connected)'), true)}
        <button className="btn" disabled={busy === 'notifications'} onClick={() => save('notifications')}>{tr('حفظ', 'Save')}</button>
      </div>
      <div className="card">
        <h3>{tr('أسعار الخدمات الإعلانية (ج.م)', 'Promotion prices (EGP)')}</h3>
        <div className="grid-3">
          {numField('monetization', 'featured_price_monthly', tr('تمييز محل / شهر', 'Featured shop / month'))}
          {numField('monetization', 'sponsored_product_price_weekly', tr('منتج ممول / أسبوع', 'Sponsored product / week'))}
          {numField('monetization', 'banner_ad_price_weekly', tr('بانر / أسبوع', 'Banner / week'))}
        </div>
        <button className="btn" disabled={busy === 'monetization'} onClick={() => save('monetization')}>{tr('حفظ', 'Save')}</button>
      </div>
      <div className="card">
        <h3>{tr('بيانات التواصل للمنصة', 'Platform contact')}</h3>
        <div className="grid-2">
          <label className="field"><span>{tr('تليفون الدعم', 'Support phone')}</span><input className="input" dir="ltr" value={s.platform?.support_phone ?? ''} onChange={(e) => set('platform', 'support_phone', e.target.value)} /></label>
          <label className="field"><span>{tr('واتساب الدعم', 'Support WhatsApp')}</span><input className="input" dir="ltr" value={s.platform?.support_whatsapp ?? ''} onChange={(e) => set('platform', 'support_whatsapp', e.target.value)} /></label>
        </div>
        <button className="btn" disabled={busy === 'platform'} onClick={() => save('platform')}>{tr('حفظ', 'Save')}</button>
      </div>
      <div className="card">
        <h3>{tr('المدفوعات الإلكترونية', 'Online payments')}</h3>
        <p className="muted">{tr('غير مفعلة. لتفعيل Paymob أو Fawry لازم تكامل على السيرفر ببيانات التاجر الخاصة بيك (راجع docs/INTEGRATIONS.md). لحد كده الدفع كاش عند الاستلام.', 'Disabled. Enabling Paymob or Fawry requires a server-side integration with your merchant credentials (see docs/INTEGRATIONS.md). Until then: cash on delivery.')}</p>
      </div>
    </div>
  );
}
