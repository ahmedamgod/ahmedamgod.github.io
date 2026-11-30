import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { ClipboardList } from 'lucide-react';
import { supabase, must } from '../../lib/supabase';
import { useLang } from '../../lib/i18n';
import { useAuth } from '../../lib/auth';
import { useNotifications } from '../../lib/notify';
import { useQuery } from '../../lib/data';
import { dateTime, money } from '../../lib/format';
import type { Order } from '../../lib/types';
import { Empty, ErrorBox, Spinner, StatusBadge } from '../../components/ui';

export default function Orders() {
  const { tr, lang } = useLang();
  const { session } = useAuth();
  const { pulse } = useNotifications();
  const q = useQuery(async () => must(await supabase.from('orders')
    .select('id,order_number,status,total,created_at,fulfillment, shops(id,name,logo_url), order_items(id)')
    .eq('customer_id', session!.user.id).order('created_at', { ascending: false }).limit(100)) as unknown as Order[], [session?.user.id]);
  useEffect(() => { if (pulse) q.reload(true); }, [pulse]); // eslint-disable-line react-hooks/exhaustive-deps

  const active = (q.data ?? []).filter((o) => !['COMPLETED', 'CANCELLED', 'REJECTED'].includes(o.status));
  const past = (q.data ?? []).filter((o) => ['COMPLETED', 'CANCELLED', 'REJECTED'].includes(o.status));
  const Row = ({ o }: { o: Order }) => (
    <Link to={`/orders/${o.id}`} className="card" style={{ display: 'block', color: 'inherit', marginTop: 0 }}>
      <div className="row-between"><b>{o.shops?.name}</b><StatusBadge status={o.status} /></div>
      <div className="row-between" style={{ marginTop: '.3rem' }}>
        <small className="muted">#{o.order_number} • {dateTime(o.created_at, lang)} • {tr(`${o.order_items?.length ?? 0} صنف`, `${o.order_items?.length ?? 0} items`)}</small>
        <b>{money(o.total, lang)}</b>
      </div>
    </Link>
  );
  return (
    <div className="page page-narrow">
      <h1>{tr('طلباتي', 'My orders')}</h1>
      <ErrorBox error={q.error} />
      {q.loading ? <Spinner /> : !q.data?.length ? <Empty icon={<ClipboardList size={34} />} title={tr('لسه مطلبتش حاجة', 'No orders yet')} action={<Link to="/" className="btn">{tr('ابدأ التسوق', 'Start shopping')}</Link>} /> : (
        <>
          {active.length > 0 && <><div className="section"><h2>{tr('طلبات جارية', 'Active')}</h2></div><div className="list">{active.map((o) => <Row key={o.id} o={o} />)}</div></>}
          {past.length > 0 && <><div className="section"><h2>{tr('الطلبات السابقة', 'Previous orders')}</h2></div><div className="list">{past.map((o) => <Row key={o.id} o={o} />)}</div></>}
        </>
      )}
    </div>
  );
}
