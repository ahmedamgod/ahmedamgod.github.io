import { useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Clock, Heart, MapPin, MessageCircle, Phone, Store, Bike, Navigation } from 'lucide-react';
import { supabase, must, rpc } from '../../lib/supabase';
import { useLang } from '../../lib/i18n';
import { useAuth } from '../../lib/auth';
import { useCart } from '../../lib/cart';
import { getSetting, readLocalLoc, useCategories, useQuery } from '../../lib/data';
import { money, telHref, waHref, dateTime } from '../../lib/format';
import { DAYS, fmt12 } from '../../lib/hours';
import type { MenuSection, Product, Shop as ShopT } from '../../lib/types';
import { Badge, Empty, Modal, Spinner, Stars, Tabs, useToast } from '../../components/ui';
import { ProductRow } from '../../components/ProductRow';
import { Lightbox, SafeImg } from '../../components/Lightbox';
import Feed from './Feed';
import { gmapsLink } from '../../lib/geo';
import { LazyMapView as MapView } from '../../components/LazyMap';

interface Review { id: string; rating: number; comment: string | null; customer_name: string; merchant_reply: string | null; created_at: string }

export default function Shop() {
  const { id } = useParams();
  const { tr, lang, pick } = useLang();
  const { session } = useAuth();
  const cart = useCart();
  const toast = useToast();
  const cats = useCategories() ?? [];
  const [tab, setTab] = useState<'products' | 'posts' | 'info' | 'reviews'>('products');
  const [confirmSwitch, setConfirmSwitch] = useState<null | (() => void)>(null);
  const [q, setQ] = useState('');
  const [photo, setPhoto] = useState<number | null>(null);

  const shop = useQuery(async () => {
    const s = must(await supabase.from('shops').select('*, is_open_now').eq('id', id!).maybeSingle()) as ShopT | null;
    if (s?.delivery_mode === 'platform') { const d = await getSetting<{ platform_fee?: number }>('delivery'); if (d?.platform_fee != null) s.delivery_fee = d.platform_fee; }
    return s;
  }, [id]);
  // delivery price for the customer's saved location (by distance when the shop prices that way)
  const quote = useQuery(async () => {
    const l = readLocalLoc();
    try { return await rpc<{ fee: number; km: number | null; source: 'road' | 'straight' | null; base_fee: number; distance_based: boolean }>('delivery_quote', { p_shop: id, p_lat: l.lat, p_lng: l.lng }); }
    catch { return null; }
  }, [id]);
  const products = useQuery(async () => must(await supabase.from('products')
    .select('*, product_images(id,url,sort_order), inventory(quantity,low_stock_threshold), product_option_groups(*, product_options(*))')
    .eq('shop_id', id!).eq('is_deleted', false).order('is_sponsored', { ascending: false }).order('sort_order').order('created_at')) as Product[], [id]);
  const sections = useQuery(async () => must(await supabase.from('menu_sections').select('*').eq('shop_id', id!).order('sort_order')) as MenuSection[], [id]);
  const [activeSec, setActiveSec] = useState<string | null>(null);
  const reviews = useQuery(async () => must(await supabase.from('reviews').select('id,rating,comment,customer_name,merchant_reply,created_at')
    .eq('shop_id', id!).eq('is_hidden', false).order('created_at', { ascending: false }).limit(50)) as Review[], [id]);
  const fav = useQuery(async () => {
    if (!session) return false;
    const { data } = await supabase.from('favorites').select('shop_id').eq('shop_id', id!).eq('customer_id', session.user.id).maybeSingle();
    return !!data;
  }, [id, session?.user.id]);

  const grouped = useMemo(() => {
    const list = (products.data ?? []).filter((p) => !q || p.name.includes(q) || (p.name_en ?? '').toLowerCase().includes(q.toLowerCase()));
    const secs = sections.data ?? [];
    const out: { id: string; title: string | null; items: Product[] }[] = secs.map((s) => ({ id: s.id, title: lang === 'en' && s.name_en ? s.name_en : s.name, items: list.filter((p) => p.section_id === s.id) }));
    const rest = list.filter((p) => !p.section_id || !secs.some((s) => s.id === p.section_id));
    if (rest.length) out.push({ id: 'other', title: secs.length ? tr('أصناف أخرى', 'Other items') : null, items: rest });
    return out.filter((g) => g.items.length);
  }, [products.data, sections.data, q, lang, tr]);
  const filtered = useMemo(() => (products.data ?? []).filter((p) => !q || p.name.includes(q) || (p.name_en ?? '').toLowerCase().includes(q.toLowerCase())), [products.data, q]);

  if (shop.loading) return <Spinner />;
  const s = shop.data;
  if (!s) return <div className="page"><Empty title={tr('المحل غير موجود أو غير متاح', 'Shop not found or unavailable')} action={<Link to="/" className="btn">{tr('الرئيسية', 'Home')}</Link>} /></div>;
  const openNow = !!s.is_open_now;
  const cat = cats.find((c) => c.id === s.category_id);

  async function toggleFav() {
    if (!session) { toast(tr('سجل دخول الأول', 'Please sign in'), 'info'); return; }
    if (fav.data) await supabase.from('favorites').delete().eq('shop_id', s!.id).eq('customer_id', session.user.id);
    else await supabase.from('favorites').insert({ shop_id: s!.id, customer_id: session.user.id });
    fav.setData(!fav.data);
    toast(fav.data ? tr('اتشال من المفضلة', 'Removed from favorites') : tr('اتضاف للمفضلة', 'Added to favorites'));
  }

  const photos = [s.cover_url, s.logo_url, ...(s.gallery ?? [])].filter((x): x is string => !!x);
  return (
    <div style={{ paddingBottom: cart.count && cart.shopId === s.id ? 90 : 0 }}>
      <Lightbox images={photos} index={photo} onClose={() => setPhoto(null)} />
      <div className="shop-hero">
        {s.cover_url ? <img className="cover" src={s.cover_url} alt="" style={{ cursor: 'zoom-in' }} onClick={() => setPhoto(0)} /> : <div style={{ height: 190 }} />}
        <div className="shop-head">
          <div className="shop-logo" onClick={() => s.logo_url && setPhoto(s.cover_url ? 1 : 0)} style={s.logo_url ? { cursor: 'zoom-in' } : undefined}>{s.logo_url ? <img src={s.logo_url} alt="" /> : <Store size={30} />}</div>
          <div style={{ flex: 1, minWidth: 0 }}>
            <h1>{lang === 'en' && s.name_en ? s.name_en : s.name}</h1>
            <div className="shop-meta" style={{ color: '#d5ebe1' }}>
              {cat && <span>{pick(cat)}</span>}
              {s.rating_count > 0 && <Stars value={s.rating_avg} count={s.rating_count} />}
              <span className={`open-dot ${openNow ? '' : 'closed'}`} style={{ color: openNow ? '#9ef0c1' : '#ffb4b4' }}>{openNow ? tr('مفتوح الآن', 'Open now') : tr('مقفول الآن', 'Closed now')}</span>
            </div>
          </div>
          <button className="icon-btn" style={{ color: fav.data ? '#F59E0B' : '#fff' }} onClick={toggleFav} aria-label={tr('المفضلة', 'Favorite')}>
            <Heart fill={fav.data ? 'currentColor' : 'none'} />
          </button>
        </div>
      </div>

      <div className="page page-narrow">
        <div className="row" style={{ marginBottom: '1rem' }}>
          {s.delivery_mode !== 'platform' && <a className="btn btn-soft btn-sm" href={telHref(s.phone)}><Phone size={16} /> {tr('اتصل بالمحل', 'Call shop')}</a>}
          {s.delivery_mode !== 'platform' && s.whatsapp && <a className="btn btn-soft btn-sm" href={waHref(s.whatsapp)} target="_blank" rel="noopener"><MessageCircle size={16} /> {tr('واتساب', 'WhatsApp')}</a>}
          {s.lat && s.lng && <a className="btn btn-ghost btn-sm" href={gmapsLink(s.lat, s.lng)} target="_blank" rel="noopener"><Navigation size={16} /> {tr('الاتجاهات', 'Directions')}</a>}
        </div>
        {(s.gallery?.length ?? 0) > 0 && (
          <div className="shop-photos hscroll" aria-label={tr('صور المحل', 'Shop photos')}>
            {s.gallery.map((g, i) => <SafeImg key={g} src={g} className="shop-photo" onClick={() => setPhoto(photos.indexOf(g) >= 0 ? photos.indexOf(g) : i)} />)}
          </div>
        )}
        <div className="row" style={{ gap: '.4rem', marginBottom: '1rem' }}>
          {s.delivery_mode === 'platform' && <Badge tone="warn"><Bike size={13} /> {tr('توصيل سوق المنطقة', 'Souq El Mantka delivery')}</Badge>}
          {s.offers_delivery && (() => {
            const qd = quote.data; const fee = Number(qd?.fee ?? s.delivery_fee);
            const label = qd?.distance_based && qd.km == null ? tr(`من ${money(qd.base_fee, lang)}`, `from ${money(qd.base_fee, lang)}`)
              : fee > 0 ? money(fee, lang) + (qd?.distance_based && qd.km != null ? (qd.source === 'road' ? tr(` (${qd.km} كم بالطريق)`, ` (${qd.km} km by road)`) : tr(` (${qd.km} كم)`, ` (${qd.km} km)`)) : '') : tr('مجاني', 'free');
            return <Badge tone="ok"><Bike size={13} /> {tr('توصيل', 'Delivery')} {label}</Badge>;
          })()}
          {s.offers_pickup && <Badge tone="info">{tr('استلام من المحل', 'Pickup')}</Badge>}
          {Number(s.min_order) > 0 && <Badge>{tr('الحد الأدنى', 'Minimum')} {money(s.min_order, lang)}</Badge>}
          {s.prep_minutes && <Badge tone="warn">⏱️ {tr(`التجهيز حوالي ${s.prep_minutes} د`, `~${s.prep_minutes} min prep`)}</Badge>}
        </div>
        {!openNow && <div className="alert alert-warn">{tr('المحل مقفول دلوقتي. تقدر تتصفح المنتجات وتطلب لما يفتح.', 'The shop is closed now. You can browse and order when it opens.')}</div>}

        <Tabs value={tab} onChange={setTab} items={[
          { id: 'products', label: tr('المنتجات', 'Products'), count: products.data?.length },
          { id: 'posts', label: tr('المنشورات', 'Posts') },
          { id: 'info', label: tr('معلومات', 'Info') },
          { id: 'reviews', label: tr('التقييمات', 'Reviews'), count: reviews.data?.length },
        ]} />

        {tab === 'products' && (
          products.loading ? <Spinner /> : (products.data?.length ?? 0) === 0 ? <Empty title={tr('المحل لسه مضافش منتجات', 'No products yet')} /> : (
            <>
              {(products.data!.length > 8) && <input className="input" style={{ marginBottom: '.8rem' }} value={q} onChange={(e) => setQ(e.target.value)} placeholder={tr('ابحث في المحل...', 'Search in shop...')} />}
              {grouped.length > 1 && (
                <nav className="menu-nav" aria-label={tr('أقسام المنيو', 'Menu sections')}>
                  <div className="hscroll">{grouped.map((g) => (
                    <button key={g.id} className={`menu-chip ${activeSec === g.id ? 'active' : ''}`}
                      onClick={() => { setActiveSec(g.id); document.getElementById(`sec-${g.id}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' }); }}>{g.title}</button>))}</div>
                </nav>
              )}
              {grouped.map((g) => (
                <section key={g.id} id={`sec-${g.id}`}>
                  {g.title && <h3 className="menu-section-title">{g.title} <small className="muted">({g.items.length})</small></h3>}
                  <div className={s.product_layout === 'list' ? 'list' : 'pgrid'}>
                    {g.items.map((p) => <ProductRow key={p.id} p={p} shop={{ id: s.id, name: s.name }} canOrder={openNow} card={s.product_layout !== 'list'} onOtherShop={(fn) => setConfirmSwitch(() => fn)} />)}
                  </div>
                </section>
              ))}
              {filtered.length === 0 && q && <Empty title={tr('مفيش نتايج', 'No results')} />}
            </>
          )
        )}

        {tab === 'posts' && <Feed shopId={s.id} />}

        {tab === 'info' && (
          <div className="card">
            {s.description && <p>{s.description}</p>}
            <div className="kv"><span><MapPin size={15} /> {tr('العنوان', 'Address')}</span><b>{s.address}</b></div>
            {s.delivery_mode !== 'platform' && <div className="kv"><span><Phone size={15} /> {tr('التليفون', 'Phone')}</span><b className="ltr">{s.phone}</b></div>}
            <div className="divider" />
            <h3><Clock size={16} /> {tr('مواعيد العمل', 'Working hours')}</h3>
            {Object.keys(s.working_hours || {}).length === 0 ? <p className="muted">{tr('حسب حالة المحل (مفتوح/مقفول)', 'Follows the open/closed switch')}</p> :
              DAYS.map((d) => {
                const h = s.working_hours[d.key];
                return <div className="kv" key={d.key}><span>{lang === 'ar' ? d.ar : d.en}</span>
                  <b>{!h || h.closed ? tr('مقفول', 'Closed') : `${fmt12(h.open, lang)} – ${fmt12(h.close, lang)}`}</b></div>;
              })}
            {s.lat && s.lng && <><div className="divider" /><MapView lat={s.lat} lng={s.lng} /></>}
            {(s.gallery?.length ?? 0) > 0 && <><div className="divider" /><div className="img-grid">{s.gallery.map((g) => <SafeImg key={g} src={g} className="img-thumb" style={{ width: 120, height: 120, cursor: 'zoom-in' }} onClick={() => setPhoto(photos.indexOf(g))} />)}</div></>}
          </div>
        )}

        {tab === 'reviews' && (
          reviews.loading ? <Spinner /> : (reviews.data?.length ?? 0) === 0 ? <Empty title={tr('مفيش تقييمات لسه', 'No reviews yet')} hint={tr('التقييم متاح بعد استلام الطلب', 'You can review after receiving an order')} /> : (
            <div className="list">
              {reviews.data!.map((r) => (
                <div key={r.id} className="card">
                  <div className="row-between"><b>{r.customer_name || tr('عميل', 'Customer')}</b><Stars value={r.rating} /></div>
                  {r.comment && <p style={{ margin: '.3rem 0' }}>{r.comment}</p>}
                  <small className="muted">{dateTime(r.created_at, lang)}</small>
                  {r.merchant_reply && <div className="alert alert-ok" style={{ marginTop: '.5rem', marginBottom: 0 }}><b>{tr('رد المحل:', 'Shop reply:')}</b> {r.merchant_reply}</div>}
                </div>
              ))}
            </div>
          )
        )}
      </div>

      {cart.count > 0 && cart.shopId === s.id && (
        <Link to="/cart" className="cart-bar">
          <span>{tr(`${cart.count} منتج في السلة`, `${cart.count} items in cart`)}</span>
          <span>{money(cart.subtotal, lang)} ←</span>
        </Link>
      )}

      <Modal open={!!confirmSwitch} onClose={() => setConfirmSwitch(null)} title={tr('سلة من محل تاني', 'Cart from another shop')}
        footer={<>
          <button className="btn btn-ghost" onClick={() => setConfirmSwitch(null)}>{tr('إلغاء', 'Cancel')}</button>
          <button className="btn btn-danger" onClick={() => { confirmSwitch?.(); setConfirmSwitch(null); toast(tr('تم بدء سلة جديدة', 'New cart started')); }}>{tr('فضّي السلة وابدأ من هنا', 'Clear cart & start here')}</button>
        </>}>
        <p>{tr(`السلة فيها منتجات من "${cart.shopName}". الطلب الواحد بيكون من محل واحد.`, `Your cart has items from "${cart.shopName}". One order = one shop.`)}</p>
      </Modal>
    </div>
  );
}
