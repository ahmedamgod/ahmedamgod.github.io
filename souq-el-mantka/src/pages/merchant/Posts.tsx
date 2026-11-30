import { useState } from 'react';
import { Megaphone, Send } from 'lucide-react';
import { supabase, must } from '../../lib/supabase';
import { useLang } from '../../lib/i18n';
import { useQuery } from '../../lib/data';
import { confetti } from '../../lib/fx';
import { Empty, Spinner, useAction } from '../../components/ui';
import { ImageUpload } from '../../components/ImageUpload';
import { FeedPost, PostCard, POST_TYPES } from '../../components/PostCard';
import { useMerchant } from './MerchantApp';

const blank = { type: 'offer' as FeedPost['type'], title: '', body: '', images: [] as string[], product_id: '', coupon_code: '', valid_until: '' };

export default function Posts() {
  const { tr } = useLang();
  const { shop } = useMerchant();
  const { busy, run } = useAction();
  const [f, setF] = useState(blank);
  const types = POST_TYPES(tr);
  const posts = useQuery(async () => {
    const rows = must(await supabase.from('posts').select('*, products(name,price)').eq('shop_id', shop.id).order('created_at', { ascending: false }).limit(50)) as any[];
    return rows.map((p) => ({ ...p, shop_name: shop.name, shop_name_en: shop.name_en, shop_logo: shop.logo_url, liked_by_me: false,
      product_name: p.products?.name ?? null, product_price: p.products?.price ?? null })) as FeedPost[];
  }, [shop.id]);
  const products = useQuery(async () => must(await supabase.from('products').select('id,name').eq('shop_id', shop.id).eq('is_deleted', false).order('name')) as { id: string; name: string }[], [shop.id]);
  const coupons = useQuery(async () => must(await supabase.from('coupons').select('code').eq('shop_id', shop.id).eq('is_active', true)) as { code: string }[], [shop.id]);

  const publish = () => run('pub', async () => {
    if (shop.status !== 'approved') throw new Error(tr('لازم المحل يتفعّل الأول علشان تنشر', 'Your shop must be approved before posting'));
    if (!f.body.trim()) throw new Error(tr('اكتب نص المنشور', 'Write the post text'));
    must(await supabase.from('posts').insert({
      shop_id: shop.id, type: f.type, title: f.title.trim() || null, body: f.body.trim(), images: f.images,
      product_id: f.product_id || null, coupon_code: f.coupon_code || null,
      valid_until: f.valid_until ? new Date(f.valid_until + 'T23:59:59').toISOString() : null,
    }));
    setF(blank); confetti({ count: 60 }); posts.reload(true);
  }, tr('اتنشر! 🎉 العملاء اللي متابعينك هيوصلهم إشعار بالعروض', 'Published! 🎉'));

  const placeholders: Record<FeedPost['type'], string> = {
    offer: tr('مثلاً: خصم 20% على كل أنواع الزيت لحد الجمعة 🔥', 'e.g. 20% off all oils until Friday 🔥'),
    recipe: tr('اكتب طريقة العمل والمكونات خطوة خطوة 👩‍🍳', 'Write the recipe step by step 👩‍🍳'),
    news: tr('مثلاً: فتحنا فرع جديد / مواعيد رمضان 📢', 'e.g. new branch / Ramadan hours 📢'),
    product: tr('عرّف العملاء بالمنتج الجديد 🛍️', 'Introduce your new product 🛍️'),
  };

  return (
    <div>
      <div className="card" style={{ marginTop: 0 }}>
        <h3><Megaphone size={18} /> {tr('منشور جديد', 'New post')}</h3>
        <p className="muted" style={{ marginTop: 0 }}>{tr('نزّل عروضك وأخبارك وطرق عمل الأكل، وهتظهر في صفحة "اكتشف" وصفحة محلك.', 'Share offers, news and recipes; they appear in Discover and on your shop page.')}</p>
        <div className="seg" style={{ marginBottom: '.8rem', gridAutoColumns: '1fr' }}>
          {(Object.keys(types) as FeedPost['type'][]).map((k) => <button key={k} className={f.type === k ? 'active' : ''} onClick={() => setF({ ...f, type: k })}>{types[k].label}</button>)}
        </div>
        <label className="field"><span>{tr('العنوان (اختياري)', 'Title (optional)')}</span><input className="input" value={f.title} maxLength={120} onChange={(e) => setF({ ...f, title: e.target.value })} /></label>
        <label className="field"><span>{tr('النص', 'Text')}</span><textarea className="input" style={{ minHeight: 120 }} value={f.body} maxLength={3000} placeholder={placeholders[f.type]} onChange={(e) => setF({ ...f, body: e.target.value })} /></label>
        <span className="label">{tr('صور (حتى 4)', 'Photos (up to 4)')}</span>
        <ImageUpload value={f.images} onChange={(images) => setF({ ...f, images })} max={4} folder="posts" />
        <div className="grid-3" style={{ marginTop: '.8rem' }}>
          <label className="field"><span>{tr('ربط بمنتج (زرار "اطلب")', 'Link a product')}</span>
            <select className="input" value={f.product_id} onChange={(e) => setF({ ...f, product_id: e.target.value })}><option value="">—</option>{(products.data ?? []).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
          {f.type === 'offer' && <label className="field"><span>{tr('كود خصم', 'Coupon code')}</span>
            <select className="input" value={f.coupon_code} onChange={(e) => setF({ ...f, coupon_code: e.target.value })}><option value="">—</option>{(coupons.data ?? []).map((c) => <option key={c.code} value={c.code}>{c.code}</option>)}</select></label>}
          {f.type === 'offer' && <label className="field"><span>{tr('العرض لحد', 'Valid until')}</span><input className="input" type="date" value={f.valid_until} onChange={(e) => setF({ ...f, valid_until: e.target.value })} /></label>}
        </div>
        <button className="btn btn-orange btn-block" disabled={busy === 'pub' || !f.body.trim()} onClick={publish}><Send size={17} /> {tr('انشر', 'Publish')}</button>
        <small className="muted">{tr('حد أقصى 10 منشورات في اليوم. المنشورات المخالفة ممكن الإدارة تخفيها.', 'Max 10 posts per day. Inappropriate posts may be hidden by admins.')}</small>
      </div>
      <div className="section"><h2>{tr('منشوراتك', 'Your posts')}</h2></div>
      {posts.loading ? <Spinner /> : !posts.data?.length ? <Empty title={tr('لسه منشرتش حاجة', 'No posts yet')} /> : (
        <div className="feed">{posts.data.map((p) => (
          <PostCard key={p.id} post={p} manage onDelete={() => confirm(tr('حذف المنشور؟', 'Delete post?')) && run(p.id, async () => { must(await supabase.from('posts').delete().eq('id', p.id)); posts.reload(true); })} />
        ))}</div>
      )}
    </div>
  );
}
