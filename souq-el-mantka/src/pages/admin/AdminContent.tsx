import { useState } from 'react';
import { supabase, must, rpc } from '../../lib/supabase';
import { useLang } from '../../lib/i18n';
import { useQuery } from '../../lib/data';
import { dateTime } from '../../lib/format';
import { Badge, Empty, Spinner, Tabs, useAction } from '../../components/ui';
import { POST_TYPES } from '../../components/PostCard';

export default function AdminContent() {
  const { tr, lang } = useLang();
  const { busy, run } = useAction();
  const [tab, setTab] = useState<'posts' | 'comments'>('posts');
  const types = POST_TYPES(tr);
  const posts = useQuery(async () => must(await supabase.from('posts').select('id,type,title,body,images,is_hidden,hidden_reason,likes_count,comments_count,created_at, shops(name)').order('created_at', { ascending: false }).limit(150)) as any[], []);
  const comments = useQuery(async () => tab !== 'comments' ? [] : must(await supabase.from('post_comments').select('id,body,author_name,is_hidden,created_at,post_id').order('created_at', { ascending: false }).limit(200)) as any[], [tab]);
  return (
    <div>
      <div className="alert alert-info">{tr('راجع المحتوى اللي المحلات والعملاء بينشروه. الإخفاء بيشيل المنشور من التطبيق وبيتسجل في سجل التدقيق.', 'Review what shops and customers publish. Hiding removes it from the app and is audited.')}</div>
      <Tabs value={tab} onChange={setTab} items={[{ id: 'posts', label: tr('المنشورات', 'Posts') }, { id: 'comments', label: tr('التعليقات', 'Comments') }]} />
      {tab === 'posts' ? (posts.loading ? <Spinner /> : !posts.data?.length ? <Empty title={tr('مفيش منشورات', 'No posts')} /> : (
        <div className="table-wrap"><table className="table">
          <thead><tr><th>{tr('المحل', 'Shop')}</th><th>{tr('النوع', 'Type')}</th><th>{tr('المحتوى', 'Content')}</th><th>❤️ / 💬</th><th>{tr('التاريخ', 'Date')}</th><th></th></tr></thead>
          <tbody>{posts.data.map((p) => (
            <tr key={p.id} className={p.is_hidden ? 'crit' : ''}><td>{p.shops?.name}</td><td><Badge tone={types[p.type as keyof typeof types].tone}>{types[p.type as keyof typeof types].label}</Badge></td>
              <td style={{ maxWidth: 380 }}>{p.images?.[0] && <img src={p.images[0]} alt="" className="img-thumb" style={{ width: 48, height: 48, float: 'inline-start', marginInlineEnd: 8 }} />}<b>{p.title}</b> <small>{p.body.slice(0, 140)}</small>
                {p.is_hidden && <><br /><Badge tone="danger">{tr('مخفي', 'Hidden')}{p.hidden_reason ? `: ${p.hidden_reason}` : ''}</Badge></>}</td>
              <td>{p.likes_count} / {p.comments_count}</td><td><small>{dateTime(p.created_at, lang)}</small></td>
              <td><button className={`btn btn-sm ${p.is_hidden ? 'btn-soft' : 'btn-danger'}`} disabled={busy === p.id} onClick={() => {
                const reason = p.is_hidden ? null : prompt(tr('سبب الإخفاء', 'Reason for hiding')) ?? undefined;
                if (reason === undefined) return;
                run(p.id, async () => { await rpc('admin_moderate_post', { p_post: p.id, p_hidden: !p.is_hidden, p_reason: reason }); posts.reload(true); });
              }}>{p.is_hidden ? tr('إظهار', 'Unhide') : tr('إخفاء', 'Hide')}</button></td></tr>))}</tbody>
        </table></div>
      )) : (comments.loading ? <Spinner /> : !comments.data?.length ? <Empty title={tr('مفيش تعليقات', 'No comments')} /> : (
        <div className="table-wrap"><table className="table">
          <thead><tr><th>{tr('الكاتب', 'Author')}</th><th>{tr('التعليق', 'Comment')}</th><th>{tr('التاريخ', 'Date')}</th><th></th></tr></thead>
          <tbody>{comments.data.map((c) => (
            <tr key={c.id} className={c.is_hidden ? 'crit' : ''}><td>{c.author_name}</td><td>{c.body}</td><td><small>{dateTime(c.created_at, lang)}</small></td>
              <td><button className={`btn btn-sm ${c.is_hidden ? 'btn-soft' : 'btn-ghost'}`} disabled={busy === String(c.id)} onClick={() => run(String(c.id), async () => {
                must(await supabase.from('post_comments').update({ is_hidden: !c.is_hidden }).eq('id', c.id)); comments.reload(true);
              })}>{c.is_hidden ? tr('إظهار', 'Unhide') : tr('إخفاء', 'Hide')}</button></td></tr>))}</tbody>
        </table></div>
      ))}
    </div>
  );
}
