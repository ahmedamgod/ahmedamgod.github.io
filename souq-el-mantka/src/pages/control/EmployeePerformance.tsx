import { useState } from 'react';
import { rpc } from '../../lib/supabase';
import { useLang } from '../../lib/i18n';
import { useQuery } from '../../lib/data';
import { Badge, ErrorBox, Spinner } from '../../components/ui';

interface EP { employee_id: string; full_name: string; phone: string; employee_code: string | null; is_supervisor: boolean; is_active: boolean;
  orders_handled: number; calls: number; merchant_calls: number; customer_calls: number; resolved: number; avg_first_contact_seconds: number | null; notes: number }

export default function EmployeePerformance() {
  const { tr } = useLang();
  const [days, setDays] = useState(30);
  const q = useQuery(() => rpc<EP[]>('employee_performance', { p_from: new Date(Date.now() - days * 864e5).toISOString() }), [days]);
  return (
    <div>
      <div className="seg" style={{ maxWidth: 360, marginBottom: '1rem' }}>{[1, 7, 30].map((n) => <button key={n} className={days === n ? 'active' : ''} onClick={() => setDays(n)}>{tr(`${n} يوم`, `${n} days`)}</button>)}</div>
      <ErrorBox error={q.error} />
      {q.loading ? <Spinner /> : <div className="table-wrap"><table className="table">
        <thead><tr><th>{tr('الموظف', 'Employee')}</th><th>{tr('طلبات تابعها', 'Orders')}</th><th>{tr('مكالمات', 'Calls')}</th><th>{tr('تاجر/عميل', 'Merchant/Customer')}</th><th>{tr('اتحلت', 'Resolved')}</th><th>{tr('متوسط أول اتصال', 'Avg first contact')}</th><th>{tr('ملاحظات', 'Notes')}</th></tr></thead>
        <tbody>{(q.data ?? []).map((e) => (
          <tr key={e.employee_id}><td><b>{e.full_name}</b> {e.is_supervisor && <Badge tone="brand">{tr('مشرف', 'Supervisor')}</Badge>} {!e.is_active && <Badge>{tr('موقوف', 'Inactive')}</Badge>}<br /><small className="muted">{e.employee_code}</small></td>
            <td>{e.orders_handled}</td><td>{e.calls}</td><td>{e.merchant_calls} / {e.customer_calls}</td><td>{e.resolved}</td>
            <td>{e.avg_first_contact_seconds != null ? `${Math.round(e.avg_first_contact_seconds)}s` : '—'}</td><td>{e.notes}</td></tr>))}</tbody>
      </table></div>}
    </div>
  );
}
