import { useState } from 'react';
import { rpc } from '../../lib/supabase';
import { useLang } from '../../lib/i18n';
import { useQuery } from '../../lib/data';
import { localPhone, telHref } from '../../lib/format';
import { Badge, Spinner, Tabs } from '../../components/ui';
import EmployeePerformance from '../control/EmployeePerformance';
import { levelLabel } from '../merchant/Overview';

interface MP { shop_id: string; shop_name: string; shop_phone: string; shop_status: string; total_orders: number; responded: number; accepted: number; rejected: number;
  unanswered: number; late_responses: number; avg_response_seconds: number | null; acceptance_rate: number | null; rejection_rate: number | null; score: number | null; level: string }

export default function AdminReports() {
  const { tr } = useLang();
  const [tab, setTab] = useState<'merchants' | 'employees'>('merchants');
  const [days, setDays] = useState(30);
  const [level, setLevel] = useState('');
  const q = useQuery(() => rpc<MP[]>('merchant_performance', { p_from: new Date(Date.now() - days * 864e5).toISOString() }), [days]);
  const rows = (q.data ?? []).filter((r) => !level || r.level === level);
  const tone = (l: string) => (l === 'excellent' ? 'ok' : l === 'good' ? 'info' : l === 'slow' ? 'warn' : l === 'unreliable' ? 'danger' : 'muted');
  return (
    <div>
      <Tabs value={tab} onChange={setTab} items={[{ id: 'merchants', label: tr('أداء استجابة التجار', 'Merchant response performance') }, { id: 'employees', label: tr('أداء الموظفين', 'Employee performance') }]} />
      {tab === 'employees' ? <EmployeePerformance /> : (<>
        <div className="row" style={{ marginBottom: '1rem' }}>
          <div className="seg">{[7, 30, 90].map((n) => <button key={n} className={days === n ? 'active' : ''} onClick={() => setDays(n)}>{tr(`${n} يوم`, `${n}d`)}</button>)}</div>
          <select className="input" style={{ maxWidth: 220 }} value={level} onChange={(e) => setLevel(e.target.value)}>
            <option value="">{tr('كل المستويات', 'All levels')}</option>{['excellent', 'good', 'slow', 'unreliable', 'new'].map((l) => <option key={l} value={l}>{levelLabel(l, tr)}</option>)}</select>
        </div>
        <p className="muted" style={{ fontSize: '.85rem' }}>{tr('الترتيب حسب النقاط: سرعة الرد 40% • الرد على الطلبات 35% • الالتزام بالمهلة 15% • نسبة القبول 10%.', 'Ranked by score: speed 40% • answered 35% • on time 15% • acceptance 10%.')}</p>
        {q.loading ? <Spinner /> : <div className="table-wrap"><table className="table">
          <thead><tr><th>#</th><th>{tr('المحل', 'Shop')}</th><th>{tr('المستوى', 'Level')}</th><th>{tr('النقاط', 'Score')}</th><th>{tr('طلبات', 'Orders')}</th><th>{tr('متوسط الرد', 'Avg response')}</th><th>{tr('قبول %', 'Accept %')}</th><th>{tr('رفض %', 'Reject %')}</th><th>{tr('بدون رد', 'Unanswered')}</th><th>{tr('متأخر', 'Late')}</th></tr></thead>
          <tbody>{rows.map((r, i) => <tr key={r.shop_id} className={r.level === 'unreliable' ? 'crit' : r.level === 'slow' ? 'hl' : ''}>
            <td>{i + 1}</td><td><b>{r.shop_name}</b><br /><a className="ltr" href={telHref(r.shop_phone)}><small>{localPhone(r.shop_phone)}</small></a></td>
            <td><Badge tone={tone(r.level) as 'ok'}>{levelLabel(r.level, tr)}</Badge></td><td><b>{r.score ?? '—'}</b></td><td>{r.total_orders}</td>
            <td>{r.avg_response_seconds != null ? `${Math.round(r.avg_response_seconds)}s` : '—'}</td><td>{r.acceptance_rate ?? '—'}</td><td>{r.rejection_rate ?? '—'}</td><td>{r.unanswered}</td><td>{r.late_responses}</td></tr>)}</tbody>
        </table></div>}
      </>)}
    </div>
  );
}
