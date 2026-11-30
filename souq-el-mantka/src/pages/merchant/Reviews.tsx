import { useState } from 'react';
import { supabase, must, rpc } from '../../lib/supabase';
import { useLang } from '../../lib/i18n';
import { useQuery } from '../../lib/data';
import { dateTime } from '../../lib/format';
import { Empty, Spinner, Stars, StatCard, useAction } from '../../components/ui';
import { useMerchant } from './MerchantApp';

interface R { id: string; rating: number; comment: string | null; customer_name: string; merchant_reply: string | null; created_at: string }
export default function Reviews() {
  const { tr, lang } = useLang();
  const { shop } = useMerchant();
  const { busy, run } = useAction();
  const [reply, setReply] = useState<Record<string, string>>({});
  const q = useQuery(async () => must(await supabase.from('reviews').select('*').eq('shop_id', shop.id).order('created_at', { ascending: false })) as R[], [shop.id]);
  return (
    <div>
      <div className="stats"><StatCard label={tr('متوسط التقييم', 'Average rating')} value={<Stars value={shop.rating_avg} />} /><StatCard label={tr('عدد التقييمات', 'Reviews')} value={shop.rating_count} /></div>
      {q.loading ? <Spinner /> : !q.data?.length ? <Empty title={tr('مفيش تقييمات لسه', 'No reviews yet')} /> : <div className="list">{q.data.map((r) => (
        <div key={r.id} className="card" style={{ marginTop: 0 }}>
          <div className="row-between"><b>{r.customer_name}</b><Stars value={r.rating} /></div>
          {r.comment && <p>{r.comment}</p>}<small className="muted">{dateTime(r.created_at, lang)}</small>
          <div className="row" style={{ marginTop: '.5rem', flexWrap: 'nowrap' }}>
            <input className="input" placeholder={tr('رد على العميل', 'Reply')} value={reply[r.id] ?? r.merchant_reply ?? ''} onChange={(e) => setReply({ ...reply, [r.id]: e.target.value })} />
            <button className="btn btn-sm" disabled={busy === r.id} onClick={() => run(r.id, async () => { await rpc('merchant_reply_review', { p_review: r.id, p_reply: reply[r.id] ?? '' }); q.reload(true); }, tr('تم الرد', 'Replied'))}>{tr('رد', 'Reply')}</button>
          </div>
        </div>))}</div>}
    </div>
  );
}
