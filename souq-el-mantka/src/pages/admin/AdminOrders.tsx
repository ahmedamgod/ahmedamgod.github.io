import { useState } from 'react';
import { Link } from 'react-router-dom';
import { supabase, must, rpc } from '../../lib/supabase';
import { useLang } from '../../lib/i18n';
import { useQuery } from '../../lib/data';
import { dateTime, localPhone, money, statusLabel } from '../../lib/format';
import type { Order, OrderStatus } from '../../lib/types';
import { Empty, Modal, Spinner, StatusBadge, useAction } from '../../components/ui';

const ALL: OrderStatus[] = ['PENDING', 'ESCALATED', 'ACCEPTED', 'REJECTED', 'PREPARING', 'READY', 'OUT_FOR_DELIVERY', 'COMPLETED', 'CANCELLED'];

export default function AdminOrders() {
  const { tr, lang } = useLang();
  const [status, setStatus] = useState<string>('');
  const [num, setNum] = useState('');
  const [cancel, setCancel] = useState<Order | null>(null);
  const [reason, setReason] = useState('');
  const { busy, run } = useAction();
  const list = useQuery(async () => {
    let qb = supabase.from('orders').select('*, shops(id,name,phone)').order('created_at', { ascending: false }).limit(200);
    if (status) qb = qb.eq('status', status);
    if (num && /^\d+$/.test(num)) qb = qb.eq('order_number', Number(num));
    return must(await qb) as Order[];
  }, [status, num]);
  return (
    <div>
      <div className="row" style={{ marginBottom: '1rem' }}>
        <select className="input" style={{ maxWidth: 220 }} value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="">{tr('كل الحالات', 'All statuses')}</option>{ALL.map((s) => <option key={s} value={s}>{statusLabel(s, tr)}</option>)}</select>
        <input className="input" style={{ maxWidth: 160 }} placeholder={tr('رقم الطلب', 'Order #')} value={num} onChange={(e) => setNum(e.target.value)} dir="ltr" />
      </div>
      {list.loading ? <Spinner /> : !list.data?.length ? <Empty title={tr('مفيش طلبات', 'No orders')} /> : <div className="table-wrap"><table className="table">
        <thead><tr><th>#</th><th>{tr('التاريخ', 'Date')}</th><th>{tr('المحل', 'Shop')}</th><th>{tr('العميل', 'Customer')}</th><th>{tr('الإجمالي', 'Total')}</th><th>{tr('الحالة', 'Status')}</th><th>{tr('زمن الرد', 'Response')}</th><th></th></tr></thead>
        <tbody>{list.data.map((o) => {
          const resp = o.responded_at ? Math.round((new Date(o.responded_at).getTime() - new Date(o.created_at).getTime()) / 1000) : null;
          return (
            <tr key={o.id} className={o.status === 'ESCALATED' ? 'crit' : o.status === 'PENDING' ? 'hl' : ''}>
              <td><b>{o.order_number}</b></td><td><small>{dateTime(o.created_at, lang)}</small></td><td>{o.shops?.name}</td>
              <td>{o.customer_name}<br /><small className="ltr muted">{localPhone(o.customer_phone)}</small></td><td>{money(o.total, lang)}</td>
              <td><StatusBadge status={o.status} />{(o.cancel_reason || o.reject_reason) && <><br /><small className="muted">{o.cancel_reason || o.reject_reason}</small></>}</td>
              <td>{resp != null ? `${resp}s` : '—'}</td>
              <td><div className="row" style={{ gap: '.3rem' }}>
                <Link className="btn btn-soft btn-sm" to={`/control?order=${o.id}`}>{tr('التفاصيل', 'Details')}</Link>
                {!['COMPLETED', 'CANCELLED', 'REJECTED'].includes(o.status) && <button className="btn btn-ghost btn-sm" onClick={() => { setCancel(o); setReason(''); }}>{tr('إلغاء', 'Cancel')}</button>}
              </div></td>
            </tr>);
        })}</tbody>
      </table></div>}
      <Modal open={!!cancel} onClose={() => setCancel(null)} title={`${tr('إلغاء إداري للطلب', 'Admin cancel')} #${cancel?.order_number}`}
        footer={<button className="btn btn-danger" disabled={!reason.trim() || !!busy} onClick={() => run('c', async () => { await rpc('admin_cancel_order', { p_order: cancel!.id, p_reason: reason }); setCancel(null); list.reload(true); }, tr('تم الإلغاء', 'Cancelled'))}>{tr('تأكيد', 'Confirm')}</button>}>
        <p className="muted">{tr('الإلغاء الإداري بيتسجل في سجل التدقيق وبيتبعت إشعار للعميل والتاجر.', 'Admin cancellations are audited and notify both customer and merchant.')}</p>
        <label className="field"><span>{tr('السبب', 'Reason')}</span><input className="input" value={reason} onChange={(e) => setReason(e.target.value)} /></label>
      </Modal>
    </div>
  );
}
