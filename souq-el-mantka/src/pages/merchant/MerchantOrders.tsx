import { useState } from 'react';
import { BellRing } from 'lucide-react';
import { supabase, must } from '../../lib/supabase';
import { useLang } from '../../lib/i18n';
import { useQuery } from '../../lib/data';
import { dateTime, money } from '../../lib/format';
import { askBrowserNotifications, audioReady, chime, unlockAudio } from '../../lib/sound';
import type { Order } from '../../lib/types';
import { Empty, Spinner, StatusBadge, Tabs } from '../../components/ui';
import { useMerchant } from './MerchantApp';
import { OrderCard } from './OrderCard';
import { PushCard } from '../../components/PushCard';

export default function MerchantOrders() {
  const { tr, lang } = useLang();
  const { shop, live } = useMerchant();
  const [tab, setTab] = useState<'new' | 'progress' | 'history'>('new');
  const [soundOk, setSoundOk] = useState(audioReady());
  const history = useQuery(async () => tab !== 'history' ? [] : must(await supabase.from('orders').select('*, order_items(*)').eq('shop_id', shop.id)
    .in('status', ['COMPLETED', 'CANCELLED', 'REJECTED']).order('created_at', { ascending: false }).limit(100)) as Order[], [tab, shop.id]);

  return (
    <div>
      <PushCard />
      {!soundOk && (
        <div className="alert alert-warn row-between">
          <span><BellRing size={16} /> {tr('فعّل صوت التنبيه علشان تسمع الطلبات الجديدة', 'Enable the alert sound to hear new orders')}</span>
          <button className="btn btn-orange btn-sm" onClick={() => { unlockAudio(); chime(); askBrowserNotifications(); setSoundOk(true); }}>{tr('تفعيل الصوت', 'Enable sound')}</button>
        </div>
      )}
      <Tabs value={tab} onChange={setTab} items={[
        { id: 'new', label: tr('طلبات جديدة', 'New'), count: live.waiting.length },
        { id: 'progress', label: tr('قيد التنفيذ', 'In progress'), count: live.inProgress.length },
        { id: 'history', label: tr('السجل', 'History') },
      ]} />
      {live.loading ? <Spinner /> : tab === 'new' ? (
        live.waiting.length ? <div className="list">{live.waiting.map((o) => <OrderCard key={o.id} o={o} onChange={live.reload} defaultPrep={shop.prep_minutes} />)}</div>
          : <Empty title={tr('مفيش طلبات مستنية ردك', 'No orders waiting')} hint={tr('أول ما يوصل طلب هتسمع تنبيه وتشوفه هنا فوراً', 'New orders appear here instantly with an alert sound')} />
      ) : tab === 'progress' ? (
        live.inProgress.length ? <div className="list">{live.inProgress.map((o) => <OrderCard key={o.id} o={o} onChange={live.reload} defaultPrep={shop.prep_minutes} />)}</div>
          : <Empty title={tr('مفيش طلبات قيد التنفيذ', 'Nothing in progress')} />
      ) : history.loading ? <Spinner /> : (
        <div className="table-wrap"><table className="table">
          <thead><tr><th>#</th><th>{tr('التاريخ', 'Date')}</th><th>{tr('العميل', 'Customer')}</th><th>{tr('الإجمالي', 'Total')}</th><th>{tr('الحالة', 'Status')}</th><th>{tr('ملاحظة', 'Note')}</th></tr></thead>
          <tbody>{(history.data ?? []).map((o) => (
            <tr key={o.id}><td>{o.order_number}</td><td>{dateTime(o.created_at, lang)}</td><td>{o.customer_name}</td><td>{money(o.total, lang)}</td>
              <td><StatusBadge status={o.status} /></td><td><small>{o.reject_reason || o.cancel_reason || ''}</small></td></tr>))}</tbody>
        </table></div>
      )}
    </div>
  );
}
