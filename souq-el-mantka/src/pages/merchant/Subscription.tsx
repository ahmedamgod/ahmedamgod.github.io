import { useState } from 'react';
import { Check } from 'lucide-react';
import { supabase, must, rpc } from '../../lib/supabase';
import { useLang } from '../../lib/i18n';
import { useQuery } from '../../lib/data';
import { dateTime, money } from '../../lib/format';
import { Badge, Spinner, useAction } from '../../components/ui';
import { useMerchant } from './MerchantApp';

export interface Plan { id: number; code: string; name_ar: string; name_en: string; price_monthly: number; max_products: number | null; featured_included: boolean; features_ar: string[]; features_en: string[]; is_active: boolean; sort_order: number }
interface Sub { id: string; plan_id: number; status: string; price: number; months: number; starts_at: string | null; ends_at: string | null; created_at: string; subscription_plans: Plan }

export default function Subscription() {
  const { tr, lang, pick } = useLang();
  const { shop } = useMerchant();
  const { busy, run } = useAction();
  const [months, setMonths] = useState(1);
  const plans = useQuery(async () => must(await supabase.from('subscription_plans').select('*').eq('is_active', true).order('sort_order')) as Plan[], []);
  const subs = useQuery(async () => must(await supabase.from('subscriptions').select('*, subscription_plans(*)').eq('shop_id', shop.id).order('created_at', { ascending: false })) as Sub[], [shop.id]);
  const prices = useQuery(async () => (must(await supabase.from('app_settings').select('value').eq('key', 'monetization').maybeSingle()) as { value: any } | null)?.value, []);
  const active = (subs.data ?? []).find((s) => s.status === 'active' && (!s.ends_at || new Date(s.ends_at) > new Date()));
  const pending = (subs.data ?? []).find((s) => s.status === 'pending_payment');

  return (
    <div>
      <div className="alert alert-info">{tr('الاشتراك بيتفعل بعد ما الإدارة تستلم المبلغ (كاش / تحويل / إنستاباي / فودافون كاش). مفيش أي خصم أوتوماتيك من حسابك.', 'Subscriptions are activated after the admin receives payment (cash / transfer / InstaPay / Vodafone Cash). Nothing is charged automatically.')}</div>
      <div className="card" style={{ marginTop: 0 }}>
        <b>{tr('باقتك الحالية:', 'Current plan:')}</b> {active ? <>{pick(active.subscription_plans)} {active.ends_at && <small className="muted">— {tr('حتى', 'until')} {dateTime(active.ends_at, lang)}</small>}</> : tr('مجاني', 'Free')}
        {pending && <div className="alert alert-warn" style={{ marginTop: '.6rem', marginBottom: 0 }}>{tr(`طلب اشتراك "${pick(pending.subscription_plans)}" في انتظار الدفع والتفعيل: ${money(pending.price, lang)}`, `Pending "${pick(pending.subscription_plans)}" request: ${money(pending.price, lang)}`)}</div>}
      </div>
      <div className="row" style={{ margin: '1rem 0 .6rem' }}><span className="label">{tr('المدة:', 'Duration:')}</span>
        <div className="seg">{[1, 3, 6, 12].map((m) => <button key={m} className={months === m ? 'active' : ''} onClick={() => setMonths(m)}>{tr(`${m} شهر`, `${m} mo`)}</button>)}</div></div>
      {plans.loading ? <Spinner /> : <div className="grid-3">{(plans.data ?? []).map((p) => (
        <div key={p.id} className="card" style={{ marginTop: 0, border: active?.plan_id === p.id ? '2px solid var(--green)' : undefined }}>
          <h3>{pick(p)}</h3>
          <div className="stat-value">{Number(p.price_monthly) ? money(p.price_monthly, lang) : tr('مجاني', 'Free')}<small className="muted"> / {tr('شهر', 'month')}</small></div>
          <ul style={{ paddingInlineStart: '1.1rem' }}>{(lang === 'en' ? p.features_en : p.features_ar).map((f) => <li key={f}><Check size={14} color="var(--green)" /> {f}</li>)}</ul>
          {Number(p.price_monthly) > 0 && <button className="btn btn-block" disabled={!!busy} onClick={() => run(String(p.id), async () => { await rpc('merchant_request_subscription', { p_shop: shop.id, p_plan: p.id, p_months: months }); subs.reload(true); },
            tr('تم إرسال الطلب للإدارة', 'Request sent to admin'))}>{tr(`اطلب الاشتراك • ${money(Number(p.price_monthly) * months, lang)}`, `Request • ${money(Number(p.price_monthly) * months, lang)}`)}</button>}
        </div>))}</div>}
      {prices.data && <div className="card">
        <h3>{tr('خدمات إعلانية إضافية', 'Extra promotion services')}</h3>
        <div className="kv"><span>{tr('ظهور مميز في الرئيسية (شهري)', 'Featured placement (monthly)')}</span><b>{money(prices.data.featured_price_monthly, lang)}</b></div>
        <div className="kv"><span>{tr('منتج ممول (أسبوعي)', 'Sponsored product (weekly)')}</span><b>{money(prices.data.sponsored_product_price_weekly, lang)}</b></div>
        <div className="kv"><span>{tr('بانر إعلاني (أسبوعي)', 'Banner ad (weekly)')}</span><b>{money(prices.data.banner_ad_price_weekly, lang)}</b></div>
        <small className="muted">{tr('للحجز تواصل مع الإدارة من صفحة الدعم.', 'Contact the admin via Support to book.')}</small>
      </div>}
      {(subs.data ?? []).length > 0 && <div className="card"><h3>{tr('السجل', 'History')}</h3>
        {subs.data!.map((s) => <div className="kv" key={s.id}><span>{pick(s.subscription_plans)} • {s.months} {tr('شهر', 'mo')} • {dateTime(s.created_at, lang)}</span>
          <Badge tone={s.status === 'active' ? 'ok' : s.status === 'pending_payment' ? 'warn' : 'muted'}>{s.status}</Badge></div>)}</div>}
    </div>
  );
}
