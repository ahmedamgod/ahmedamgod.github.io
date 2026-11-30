import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Sparkles } from 'lucide-react';
import { rpc } from '../../lib/supabase';
import { useLang } from '../../lib/i18n';
import { readLocalLoc, useRefreshable } from '../../lib/data';
import { errorMessage } from '../../lib/format';
import { Empty, ErrorBox, Spinner, Tabs } from '../../components/ui';
import { FeedPost, PostCard } from '../../components/PostCard';

type T = 'all' | 'offer' | 'recipe' | 'news';

export default function Feed({ shopId }: { shopId?: string }) {
  const { tr } = useLang();
  const [params, setParams] = useSearchParams();
  const [tab, setTabState] = useState<T>((params.get('type') as T) || 'all');
  const [posts, setPosts] = useState<FeedPost[]>([]);
  const [loading, setLoading] = useState(true);
  const [more, setMore] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const loc = readLocalLoc();

  const load = useCallback(async (before?: string) => {
    setLoading(true);
    try {
      const rows = await rpc<FeedPost[]>('get_feed', { p_type: tab === 'all' ? null : tab, p_shop: shopId ?? null,
        p_city_id: shopId ? null : loc.city_id, p_before: before ?? null, p_limit: 15 });
      setPosts((p) => (before ? [...p, ...rows] : rows)); setMore(rows.length === 15); setError(null);
    } catch (e) { setError(errorMessage(e, tr)); }
    finally { setLoading(false); }
  }, [tab, shopId, loc.city_id, tr]);
  useEffect(() => { load(); }, [load]);
  useRefreshable(() => load());
  const setTab = (t: T) => { setTabState(t); if (!shopId) setParams(t === 'all' ? {} : { type: t }, { replace: true }); };

  const body = (
    <>
      <Tabs value={tab} onChange={setTab} items={[
        { id: 'all', label: tr('الكل', 'All') }, { id: 'offer', label: tr('عروض 🔥', 'Offers 🔥') },
        { id: 'recipe', label: tr('طريقة عمل 👩‍🍳', 'Recipes 👩‍🍳') }, { id: 'news', label: tr('أخبار 📢', 'News 📢') }]} />
      <ErrorBox error={error} />
      {loading && posts.length === 0 ? <Spinner /> : error && posts.length === 0 ? null : posts.length === 0 ? (
        <Empty icon={<Sparkles size={32} />} title={tr('لسه مفيش منشورات هنا', 'No posts yet')} hint={tr('أول ما المحلات تنزل عروض ووصفات هتلاقيها هنا', 'Offers and recipes from shops will show up here')} />
      ) : (
        <div className="feed">
          {posts.map((p) => <PostCard key={p.id} post={p} />)}
          {more && <button className="btn btn-ghost btn-block" disabled={loading} onClick={() => load(posts[posts.length - 1]?.created_at)}>{loading ? '...' : tr('عرض المزيد', 'Load more')}</button>}
        </div>
      )}
    </>
  );
  if (shopId) return body;
  return (
    <div className="page page-narrow">
      <h1 className="feed-title"><Sparkles size={22} /> {tr('اكتشف', 'Discover')}</h1>
      <p className="muted" style={{ marginTop: '-.3rem' }}>{tr('عروض وأخبار ووصفات من محلات منطقتك', 'Offers, news and recipes from local shops')}</p>
      {body}
    </div>
  );
}
