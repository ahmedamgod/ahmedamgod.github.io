import { useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Heart, MessageCircle, Share2, Store, Copy, Trash2, Send, ShoppingBag, Clock } from 'lucide-react';
import { supabase, rpc, must } from '../lib/supabase';
import { useLang } from '../lib/i18n';
import { useAuth } from '../lib/auth';
import { dateTime, errorMessage, money, timeAgo } from '../lib/format';
import { haptic } from '../lib/fx';
import { Badge, useToast } from './ui';

export interface FeedPost {
  id: string; shop_id: string; type: 'offer' | 'recipe' | 'news' | 'product'; title: string | null; body: string; images: string[];
  product_id: string | null; coupon_code: string | null; valid_until: string | null; likes_count: number; comments_count: number;
  created_at: string; shop_name: string; shop_name_en: string | null; shop_logo: string | null; liked_by_me: boolean;
  product_name: string | null; product_price: number | null; is_hidden?: boolean; hidden_reason?: string | null;
}
interface Comment { id: number; user_id: string; author_name: string; body: string; created_at: string; is_hidden: boolean }

export const POST_TYPES = (tr: (a: string, b: string) => string) => ({
  offer: { label: tr('عرض 🔥', 'Offer 🔥'), tone: 'warn' as const },
  recipe: { label: tr('طريقة عمل 👩‍🍳', 'Recipe 👩‍🍳'), tone: 'ok' as const },
  news: { label: tr('خبر 📢', 'News 📢'), tone: 'info' as const },
  product: { label: tr('منتج جديد 🛍️', 'New product 🛍️'), tone: 'brand' as const },
});

export function PostCard({ post, manage, onDelete }: { post: FeedPost; manage?: boolean; onDelete?: () => void }) {
  const { tr, lang } = useLang();
  const { session } = useAuth();
  const toast = useToast();
  const nav = useNavigate();
  const [liked, setLiked] = useState(post.liked_by_me);
  const [likes, setLikes] = useState(post.likes_count);
  const [pop, setPop] = useState(0);
  const [burst, setBurst] = useState(0);
  const [expanded, setExpanded] = useState(false);
  const [showComments, setShowComments] = useState(false);
  const [comments, setComments] = useState<Comment[] | null>(null);
  const [count, setCount] = useState(post.comments_count);
  const [text, setText] = useState('');
  const [slide, setSlide] = useState(0);
  const lastTap = useRef(0);
  const types = POST_TYPES(tr);
  const long = post.body.length > 260;
  const expired = post.valid_until && new Date(post.valid_until) < new Date();

  async function like(forceOn = false) {
    if (!session) { toast(tr('سجّل دخول علشان تعمل لايك', 'Sign in to like'), 'info'); return; }
    if (forceOn && liked) { setBurst((b) => b + 1); return; }
    const next = !liked;
    setLiked(next); setLikes((n) => n + (next ? 1 : -1)); if (next) { setPop((p) => p + 1); setBurst((b) => b + 1); haptic(15); }
    try { await rpc('toggle_post_like', { p_post: post.id }); }
    catch (e) { setLiked(!next); setLikes((n) => n + (next ? -1 : 1)); toast(errorMessage(e, tr), 'danger'); }
  }
  function tapImage() {
    const now = Date.now();
    if (now - lastTap.current < 320) like(true);
    lastTap.current = now;
  }
  async function loadComments() {
    const rows = must(await supabase.from('post_comments').select('id,user_id,author_name,body,created_at,is_hidden').eq('post_id', post.id).order('created_at').limit(100)) as Comment[];
    setComments(rows);
  }
  async function toggleComments() { const v = !showComments; setShowComments(v); if (v && !comments) loadComments(); }
  async function send() {
    if (!session) { nav('/login'); return; }
    const body = text.trim(); if (!body) return;
    try {
      must(await supabase.from('post_comments').insert({ post_id: post.id, body }));
      setText(''); setCount((c) => c + 1); haptic(10); loadComments();
    } catch (e) { toast(errorMessage(e, tr), 'danger'); }
  }
  async function removeComment(id: number) {
    must(await supabase.from('post_comments').delete().eq('id', id)); setCount((c) => Math.max(0, c - 1)); loadComments();
  }
  async function share() {
    const url = `${location.origin}${location.pathname}#/shop/${post.shop_id}`;
    const title = `${post.shop_name} – ${post.title ?? types[post.type].label}`;
    try {
      if (navigator.share) await navigator.share({ title, text: post.title ?? post.body.slice(0, 80), url });
      else { await navigator.clipboard.writeText(url); toast(tr('اتنسخ الرابط', 'Link copied')); }
    } catch { /* cancelled */ }
  }

  return (
    <article className={`post ${post.is_hidden ? 'post-hidden' : ''}`}>
      <header className="post-head">
        <Link to={`/shop/${post.shop_id}`} className="post-avatar">{post.shop_logo ? <img src={post.shop_logo} alt="" /> : <Store size={20} />}</Link>
        <div style={{ flex: 1, minWidth: 0 }}>
          <Link to={`/shop/${post.shop_id}`} className="post-shop">{lang === 'en' && post.shop_name_en ? post.shop_name_en : post.shop_name}</Link>
          <small className="muted">{timeAgo(post.created_at, tr)}</small>
        </div>
        <Badge tone={types[post.type].tone}>{types[post.type].label}</Badge>
        {manage && onDelete && <button className="icon-btn" style={{ color: 'var(--red)' }} onClick={onDelete} aria-label={tr('حذف', 'Delete')}><Trash2 size={17} /></button>}
      </header>
      {post.is_hidden && <div className="alert alert-danger" style={{ margin: '0 .9rem .6rem' }}>{tr('مخفي بواسطة الإدارة', 'Hidden by admin')}{post.hidden_reason ? `: ${post.hidden_reason}` : ''}</div>}
      <div className="post-text">
        {post.title && <h3>{post.title}</h3>}
        <p className={long && !expanded ? 'clamp' : ''}>{post.body}</p>
        {long && <button className="link-btn" onClick={() => setExpanded(!expanded)}>{expanded ? tr('أقل', 'Less') : tr('اقرأ المزيد', 'Read more')}</button>}
      </div>
      {post.images.length > 0 && (
        <div className="post-media" onClick={tapImage}>
          <div className="post-slides" onScroll={(e) => { const el = e.currentTarget; setSlide(Math.round(Math.abs(el.scrollLeft) / el.clientWidth)); }}>
            {post.images.map((u) => <img key={u} src={u} alt="" loading="lazy" />)}
          </div>
          {post.images.length > 1 && <span className="post-count">{slide + 1}/{post.images.length}</span>}
          {burst > 0 && <Heart key={burst} className="heart-burst" fill="currentColor" size={96} />}
        </div>
      )}
      {(post.coupon_code || post.valid_until || post.product_id) && (
        <div className="post-extras">
          {post.coupon_code && <button className="coupon-chip" onClick={() => { navigator.clipboard?.writeText(post.coupon_code!); haptic(10); toast(tr(`اتنسخ الكود ${post.coupon_code}`, `Copied ${post.coupon_code}`)); }}>
            <Copy size={14} /> {tr('كود الخصم', 'Code')}: <b className="ltr">{post.coupon_code}</b></button>}
          {post.valid_until && <span className={`muted ${expired ? 'expired' : ''}`} style={{ fontSize: '.8rem' }}><Clock size={13} /> {expired ? tr('العرض انتهى', 'Offer ended') : `${tr('لحد', 'Until')} ${dateTime(post.valid_until, lang)}`}</span>}
          {post.product_id && post.product_name && <Link to={`/shop/${post.shop_id}`} className="btn btn-orange btn-sm"><ShoppingBag size={15} /> {post.product_name}{post.product_price != null && ` • ${money(post.product_price, lang)}`} — {tr('اطلب', 'Order')}</Link>}
        </div>
      )}
      <footer className="post-actions">
        <button className={`act ${liked ? 'liked' : ''}`} onClick={() => like()} aria-pressed={liked} aria-label={tr('إعجاب', 'Like')}>
          <Heart key={pop} className={pop ? 'pop' : ''} size={21} fill={liked ? 'currentColor' : 'none'} /> {likes > 0 && likes}
        </button>
        <button className="act" onClick={toggleComments} aria-label={tr('تعليقات', 'Comments')}><MessageCircle size={21} /> {count > 0 && count}</button>
        <button className="act" onClick={share} aria-label={tr('مشاركة', 'Share')}><Share2 size={20} /></button>
      </footer>
      {showComments && (
        <div className="comments">
          {comments === null ? <small className="muted">…</small> : comments.length === 0 ? <small className="muted">{tr('كن أول واحد يعلّق 💬', 'Be the first to comment 💬')}</small> :
            comments.map((c) => (
              <div key={c.id} className={`comment ${c.is_hidden ? 'post-hidden' : ''}`}>
                <b>{c.author_name}</b> <span>{c.body}</span> <small className="muted">{timeAgo(c.created_at, tr)}</small>
                {(manage || c.user_id === session?.user.id) && <button className="link-btn" style={{ color: 'var(--red)' }} onClick={() => removeComment(c.id)}>{tr('حذف', 'Delete')}</button>}
              </div>))}
          <div className="row" style={{ flexWrap: 'nowrap', marginTop: '.4rem' }}>
            <input className="input" value={text} maxLength={500} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && send()}
              placeholder={session ? tr('اكتب تعليق...', 'Write a comment...') : tr('سجّل دخول علشان تعلّق', 'Sign in to comment')} />
            <button className="btn btn-sm" onClick={send} disabled={!text.trim()} aria-label={tr('إرسال', 'Send')}><Send size={16} /></button>
          </div>
        </div>
      )}
    </article>
  );
}
