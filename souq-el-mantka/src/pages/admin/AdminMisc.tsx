import { useState } from 'react';
import { supabase, must } from '../../lib/supabase';
import { useLang } from '../../lib/i18n';
import { useAuth } from '../../lib/auth';
import { useQuery } from '../../lib/data';
import { dateTime } from '../../lib/format';
import { Badge, Empty, Modal, Spinner, Tabs, useAction } from '../../components/ui';

interface T { id: string; user_id: string; order_id: string | null; type: string; subject: string; message: string; status: string; reply: string | null; created_at: string; assigned_to: string | null }

export function AdminTickets() {
  const { tr, lang } = useLang();
  const { session } = useAuth();
  const [tab, setTab] = useState<'open' | 'all'>('open');
  const [sel, setSel] = useState<T | null>(null);
  const [reply, setReply] = useState('');
  const { busy, run } = useAction();
  const q = useQuery(async () => {
    let qb = supabase.from('support_tickets').select('*').order('created_at', { ascending: false }).limit(300);
    if (tab === 'open') qb = qb.in('status', ['open', 'in_progress']);
    return must(await qb) as T[];
  }, [tab]);
  const update = (status: string) => run('u', async () => {
    must(await supabase.from('support_tickets').update({ status, reply: reply || sel!.reply, assigned_to: session!.user.id }).eq('id', sel!.id));
    setSel(null); q.reload(true);
  }, tr('تم التحديث', 'Updated'));
  return (
    <div>
      <Tabs value={tab} onChange={setTab} items={[{ id: 'open', label: tr('مفتوحة', 'Open') }, { id: 'all', label: tr('الكل', 'All') }]} />
      {q.loading ? <Spinner /> : !q.data?.length ? <Empty title={tr('مفيش شكاوى', 'No tickets')} /> : <div className="table-wrap"><table className="table">
        <thead><tr><th>{tr('التاريخ', 'Date')}</th><th>{tr('النوع', 'Type')}</th><th>{tr('الموضوع', 'Subject')}</th><th>{tr('الحالة', 'Status')}</th><th></th></tr></thead>
        <tbody>{q.data.map((t) => <tr key={t.id}><td><small>{dateTime(t.created_at, lang)}</small></td><td><Badge tone={t.type === 'complaint' ? 'danger' : 'info'}>{t.type}</Badge></td>
          <td><b>{t.subject}</b><br /><small className="muted">{t.message.slice(0, 90)}</small></td><td>{t.status}</td>
          <td><button className="btn btn-soft btn-sm" onClick={() => { setSel(t); setReply(t.reply ?? ''); }}>{tr('فتح', 'Open')}</button></td></tr>)}</tbody></table></div>}
      {sel && <Modal open onClose={() => setSel(null)} title={sel.subject} footer={<>
        <button className="btn btn-ghost" disabled={!!busy} onClick={() => update('in_progress')}>{tr('قيد المعالجة', 'In progress')}</button>
        <button className="btn" disabled={!!busy} onClick={() => update('resolved')}>{tr('تم الحل', 'Resolved')}</button></>}>
        <p>{sel.message}</p>
        {sel.order_id && <a href={`#/control?order=${sel.order_id}`}>{tr('عرض الطلب المرتبط', 'View linked order')}</a>}
        <label className="field" style={{ marginTop: '.6rem' }}><span>{tr('الرد على المستخدم', 'Reply to user')}</span><textarea className="input" value={reply} onChange={(e) => setReply(e.target.value)} /></label>
      </Modal>}
    </div>
  );
}

interface A { id: number; actor_id: string | null; action: string; entity_type: string; entity_id: string | null; details: unknown; created_at: string }
export function AdminAudit() {
  const { tr, lang } = useLang();
  const [open, setOpen] = useState<number | null>(null);
  const q = useQuery(async () => {
    const rows = must(await supabase.from('audit_logs').select('*').order('created_at', { ascending: false }).limit(300)) as A[];
    const ids = [...new Set(rows.map((r) => r.actor_id).filter(Boolean))] as string[];
    const people = ids.length ? (must(await supabase.from('profiles').select('id,full_name').in('id', ids)) as { id: string; full_name: string }[]) : [];
    return rows.map((r) => ({ ...r, actor: people.find((p) => p.id === r.actor_id)?.full_name ?? tr('النظام', 'system') }));
  }, []);
  return q.loading ? <Spinner /> : (
    <div className="table-wrap"><table className="table">
      <thead><tr><th>{tr('الوقت', 'Time')}</th><th>{tr('المستخدم', 'Actor')}</th><th>{tr('الإجراء', 'Action')}</th><th>{tr('العنصر', 'Entity')}</th><th></th></tr></thead>
      <tbody>{(q.data ?? []).map((a) => <tr key={a.id}><td><small>{dateTime(a.created_at, lang)}</small></td><td>{a.actor}</td><td><b>{a.action}</b></td><td><small>{a.entity_type} {a.entity_id?.slice(0, 8)}</small></td>
        <td>{open === a.id ? <pre style={{ maxWidth: 420, whiteSpace: 'pre-wrap', fontSize: '.72rem', direction: 'ltr' }}>{JSON.stringify(a.details, null, 1)}</pre>
          : <button className="btn btn-ghost btn-sm" onClick={() => setOpen(a.id)}>{tr('تفاصيل', 'Details')}</button>}</td></tr>)}</tbody>
    </table></div>
  );
}
