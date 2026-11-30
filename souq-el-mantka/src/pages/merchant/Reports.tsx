import { useState } from 'react';
import { supabase, must, rpc } from '../../lib/supabase';
import { useLang } from '../../lib/i18n';
import { useQuery } from '../../lib/data';
import { money, dateTime } from '../../lib/format';
import { Badge, Bars, Spinner, StatCard } from '../../components/ui';
import { useMerchant } from './MerchantApp';
import { levelLabel, Perf } from './Overview';

export default function Reports() {
  const { tr, lang } = useLang();
  const { shop } = useMerchant();
  const [days, setDays] = useState(30);
  const d = useQuery(() => rpc<any>('merchant_dashboard', { p_shop: shop.id }), [shop.id]);
  const orders = useQuery(async () => must(await supabase.from('orders').select('id,status,total,created_at,completed_at,responded_at')
    .eq('shop_id', shop.id).gte('created_at', new Date(Date.now() - days * 864e5).toISOString())) as { status: string; total: number; created_at: string; responded_at: string | null }[], [shop.id, days]);
  const comm = useQuery(async () => must(await supabase.from('commissions').select('id,order_total,rate,amount,status,created_at').eq('shop_id', shop.id).order('created_at', { ascending: false }).limit(100)) as any[], [shop.id]);
  const perf: Perf | null = d.data?.performance ?? null;
  const list = orders.data ?? [];
  const completed = list.filter((o) => o.status === 'COMPLETED');
  const revenue = completed.reduce((s, o) => s + Number(o.total), 0);

  return (
    <div>
      <div className="seg" style={{ maxWidth: 360, marginBottom: '1rem' }}>
        {[7, 30, 90].map((n) => <button key={n} className={days === n ? 'active' : ''} onClick={() => setDays(n)}>{tr(`${n} يوم`, `${n} days`)}</button>)}
      </div>
      {orders.loading ? <Spinner /> : (
        <div className="stats">
          <StatCard label={tr('إجمالي الطلبات', 'Orders')} value={list.length} />
          <StatCard label={tr('مكتملة', 'Completed')} value={completed.length} tone="brand" />
          <StatCard label={tr('مرفوضة/ملغاة', 'Rejected/cancelled')} value={list.filter((o) => ['REJECTED', 'CANCELLED'].includes(o.status)).length} tone="danger" />
          <StatCard label={tr('المبيعات', 'Revenue')} value={money(revenue, lang)} />
          <StatCard label={tr('متوسط الطلب', 'Avg order')} value={money(completed.length ? revenue / completed.length : 0, lang)} tone="info" />
        </div>
      )}
      {d.data && <div className="card" style={{ marginTop: 0 }}>
        <h3>{tr('المبيعات اليومية (14 يوم)', 'Daily sales (14 days)')}</h3>
        <Bars label={tr('ج.م', 'EGP')} data={d.data.daily.map((x: any) => ({ label: x.day.slice(5), value: Number(x.sales) }))} valueFmt={(n) => String(Math.round(n))} />
      </div>}
      {perf && <div className="card">
        <div className="card-title"><h3>{tr('مؤشر سرعة الاستجابة (30 يوم)', 'Response performance (30 days)')}</h3><b className={`level-${perf.level}`}>{levelLabel(perf.level, tr)}</b></div>
        <div className="grid-3">
          <div className="kv"><span>{tr('متوسط وقت الرد', 'Avg response')}</span><b>{perf.avg_response_seconds != null ? `${Math.round(perf.avg_response_seconds)}s` : '—'}</b></div>
          <div className="kv"><span>{tr('نسبة القبول', 'Acceptance')}</span><b>{perf.acceptance_rate ?? '—'}%</b></div>
          <div className="kv"><span>{tr('نسبة الرفض', 'Rejection')}</span><b>{perf.rejection_rate ?? '—'}%</b></div>
          <div className="kv"><span>{tr('طلبات بدون رد', 'Unanswered')}</span><b>{perf.unanswered}</b></div>
          <div className="kv"><span>{tr('ردود متأخرة', 'Late responses')}</span><b>{perf.late_responses}</b></div>
          <div className="kv"><span>{tr('النقاط', 'Score')}</span><b>{perf.score ?? '—'} / 100</b></div>
        </div>
        <small className="muted">{tr('الرد خلال 30 ثانية بيحافظ على تقييم "ممتاز" وبيرفع ترتيب محلك.', 'Responding within 30s keeps an "Excellent" rating and improves your ranking.')}</small>
      </div>}
      <div className="card">
        <h3>{tr('عمولات المنصة', 'Platform commissions')}</h3>
        <p className="muted">{tr('العمولة بتتحسب على الطلبات المكتملة فقط وبتتسدد يدوياً للإدارة (مفيش خصم أوتوماتيك).', 'Commission is computed on completed orders only and settled manually (nothing is charged automatically).')}</p>
        {(comm.data ?? []).length === 0 ? <p className="muted">—</p> : <div className="table-wrap"><table className="table">
          <thead><tr><th>{tr('التاريخ', 'Date')}</th><th>{tr('قيمة الطلب', 'Order')}</th><th>{tr('النسبة', 'Rate')}</th><th>{tr('العمولة', 'Commission')}</th><th>{tr('الحالة', 'Status')}</th></tr></thead>
          <tbody>{comm.data!.map((c) => <tr key={c.id}><td>{dateTime(c.created_at, lang)}</td><td>{money(c.order_total, lang)}</td><td>{(c.rate * 100).toFixed(1)}%</td><td>{money(c.amount, lang)}</td>
            <td><Badge tone={c.status === 'paid' ? 'ok' : c.status === 'waived' ? 'muted' : 'warn'}>{c.status === 'paid' ? tr('مسددة', 'Paid') : c.status === 'waived' ? tr('معفاة', 'Waived') : tr('مستحقة', 'Due')}</Badge></td></tr>)}</tbody>
        </table></div>}
      </div>
    </div>
  );
}
