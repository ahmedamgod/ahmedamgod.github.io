import { useState } from 'react';
import { useLocation } from 'react-router-dom';
import { supabase, must } from '../../lib/supabase';
import { useLang } from '../../lib/i18n';
import { useAuth } from '../../lib/auth';
import { useQuery } from '../../lib/data';
import { dateTime } from '../../lib/format';
import { Badge, Empty, useAction } from '../../components/ui';

interface Ticket { id: string; type: string; subject: string; message: string; status: string; reply: string | null; created_at: string; order_id: string | null }

export default function Support() {
  const { tr, lang } = useLang();
  const { session } = useAuth();
  const loc = useLocation() as { state?: { orderId?: string } };
  const [type, setType] = useState('complaint');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const { busy, run } = useAction();
  const q = useQuery(async () => must(await supabase.from('support_tickets').select('*').eq('user_id', session!.user.id).order('created_at', { ascending: false })) as Ticket[], [session?.user.id]);

  async function send() {
    const ok = await run('send', async () => {
      must(await supabase.from('support_tickets').insert({ user_id: session!.user.id, type, subject: subject.trim(), message: message.trim(), order_id: loc.state?.orderId ?? null }));
    }, tr('تم إرسال رسالتك وهنرد عليك قريب', 'Sent. We will reply soon'));
    if (ok) { setSubject(''); setMessage(''); q.reload(); }
  }
  const statusTone = (s: string) => (s === 'resolved' || s === 'closed' ? 'ok' : s === 'in_progress' ? 'info' : 'warn');
  return (
    <div className="page page-narrow">
      <h1>{tr('الدعم والشكاوى', 'Support & complaints')}</h1>
      <div className="card">
        {loc.state?.orderId && <div className="alert alert-info">{tr('الشكوى مرتبطة بالطلب', 'Linked to the order')}</div>}
        <div className="seg" style={{ marginBottom: '.8rem' }}>
          {[['complaint', tr('شكوى', 'Complaint')], ['inquiry', tr('استفسار', 'Inquiry')], ['suggestion', tr('اقتراح', 'Suggestion')]].map(([k, l]) =>
            <button key={k} className={type === k ? 'active' : ''} onClick={() => setType(k)}>{l}</button>)}
        </div>
        <label className="field"><span>{tr('الموضوع', 'Subject')}</span><input className="input" value={subject} onChange={(e) => setSubject(e.target.value)} maxLength={150} /></label>
        <label className="field"><span>{tr('التفاصيل', 'Details')}</span><textarea className="input" value={message} onChange={(e) => setMessage(e.target.value)} maxLength={3000} /></label>
        <button className="btn btn-block" disabled={busy === 'send' || subject.trim().length < 3 || message.trim().length < 3} onClick={send}>{tr('إرسال', 'Send')}</button>
      </div>
      <div className="section"><h2>{tr('رسائلي', 'My tickets')}</h2></div>
      {!q.data?.length ? <Empty title={tr('مفيش رسائل', 'No tickets')} /> : <div className="list">{q.data.map((t) => (
        <div key={t.id} className="card" style={{ marginTop: 0 }}>
          <div className="row-between"><b>{t.subject}</b><Badge tone={statusTone(t.status) as 'ok'}>{t.status}</Badge></div>
          <p style={{ margin: '.3rem 0' }}>{t.message}</p>
          <small className="muted">{dateTime(t.created_at, lang)}</small>
          {t.reply && <div className="alert alert-ok" style={{ marginTop: '.5rem', marginBottom: 0 }}><b>{tr('رد الدعم:', 'Reply:')}</b> {t.reply}</div>}
        </div>))}</div>}
    </div>
  );
}
