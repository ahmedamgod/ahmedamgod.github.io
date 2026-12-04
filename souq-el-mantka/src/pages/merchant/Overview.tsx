import { Link } from 'react-router-dom';
import { ClipboardList, Clock, TrendingUp, Wallet, Gauge, AlertTriangle } from 'lucide-react';
import { rpc } from '../../lib/supabase';
import { useLang } from '../../lib/i18n';
import { useQuery } from '../../lib/data';
import { money } from '../../lib/format';
import { Bars, Spinner, StatCard } from '../../components/ui';
import { useMerchant } from './MerchantApp';
import { OrderCard } from './OrderCard';
import { PushCard } from '../../components/PushCard';

export interface Perf { total_orders: number; responded: number; accepted: number; rejected: number; unanswered: number; late_responses: number;
  avg_response_seconds: number | null; acceptance_rate: number | null; rejection_rate: number | null; score: number | null; level: string }
export const levelLabel = (l: string, tr: (a: string, b: string) => string) =>
  ({ excellent: tr('استجابة ممتازة', 'Excellent response'), good: tr('استجابة جيدة', 'Good response'), slow: tr('استجابة بطيئة', 'Slow response'),
    unreliable: tr('استجابة غير موثوقة', 'Unreliable response'), new: tr('جديد – لا توجد بيانات', 'New – no data') } as Record<string, string>)[l] ?? l;

export default function Overview() {
  const { tr, lang } = useLang();
  const { shop, live } = useMerchant();
  const d = useQuery(() => rpc<any>('merchant_dashboard', { p_shop: shop.id }), [shop.id, live.orders.length]);
  const perf: Perf | null = d.data?.performance ?? null;
  return (
    <div>
      <PushCard />
      {live.waiting.length > 0 && (<>
        <div className="alert alert-warn"><AlertTriangle size={16} /> {tr(`عندك ${live.waiting.length} طلب مستني ردك!`, `${live.waiting.length} order(s) waiting for you!`)}</div>
        <div className="list" style={{ marginBottom: '1rem' }}>{live.waiting.map((o) => <OrderCard key={o.id} o={o} onChange={live.reload} defaultPrep={shop.prep_minutes} />)}</div>
      </>)}
      {d.loading ? <Spinner /> : d.data && (<>
        <div className="stats">
          <StatCard label={tr('طلبات النهارده', 'Orders today')} value={d.data.today_orders} icon={<ClipboardList />} />
          <StatCard label={tr('قيد التنفيذ', 'In progress')} value={d.data.in_progress} icon={<Clock />} tone="info" />
          <StatCard label={tr('مبيعات النهارده', 'Sales today')} value={money(d.data.sales_today, lang)} icon={<Wallet />} />
          <StatCard label={tr('مبيعات 30 يوم', 'Sales 30 days')} value={money(d.data.sales_30d, lang)} icon={<TrendingUp />} />
          <StatCard label={tr('متوسط وقت الرد', 'Avg response')} value={perf?.avg_response_seconds != null ? `${Math.round(perf.avg_response_seconds)} ${tr('ث', 's')}` : '—'}
            icon={<Gauge />} tone={perf && ['slow', 'unreliable'].includes(perf.level) ? 'danger' : 'brand'} hint={perf ? levelLabel(perf.level, tr) : ''} />
          <StatCard label={tr('عمولة مستحقة للمنصة', 'Commission due')} value={money(d.data.commission_due, lang)} icon={<Wallet />} tone="warn" />
        </div>
        <div className="grid-2 stack-sm">
          <div className="card" style={{ marginTop: 0 }}>
            <h3>{tr('مبيعات آخر 14 يوم', 'Sales – last 14 days')}</h3>
            <Bars label={tr('ج.م', 'EGP')} data={(d.data.daily ?? []).map((x: any) => ({ label: x.day.slice(8, 10), value: Number(x.sales) }))} valueFmt={(n) => String(Math.round(n))} />
          </div>
          <div className="card" style={{ marginTop: 0 }}>
            <h3>{tr('الأكثر مبيعاً (30 يوم)', 'Top products (30d)')}</h3>
            {(d.data.top_products ?? []).length === 0 ? <p className="muted">{tr('لسه مفيش مبيعات مكتملة', 'No completed sales yet')}</p> :
              d.data.top_products.map((p: any) => <div className="kv" key={p.name}><span>{p.name}</span><b>{p.qty} • {money(p.revenue, lang)}</b></div>)}
          </div>
        </div>
      </>)}
      <div className="row" style={{ marginTop: '1rem' }}>
        <Link to="/merchant/products" className="btn btn-soft">{tr('إدارة المنتجات', 'Manage products')}</Link>
        <Link to="/merchant/store" className="btn btn-soft">{tr('تعديل بيانات المحل', 'Edit store')}</Link>
        <Link to={`/shop/${shop.id}`} className="btn btn-ghost">{tr('شوف صفحة محلك كعميل', 'View as customer')}</Link>
      </div>
    </div>
  );
}
