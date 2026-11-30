import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ChevronDown, MapPin, Search, Store } from 'lucide-react';
import { supabase, rpc } from '../../lib/supabase';
import { useLang } from '../../lib/i18n';
import { useAuth } from '../../lib/auth';
import { Loc, readLocalLoc, useCategories, useCities, useNeighborhoods, useQuery } from '../../lib/data';
import type { NearbyShop } from '../../lib/types';
import { Badge, CategoryIcon, Empty, ErrorBox, Spinner } from '../../components/ui';
import { ShopCard } from '../../components/ShopCard';
import { LocationModal } from '../../components/LocationModal';
import { InstallBanner } from '../../components/InstallBanner';
import { greeting } from '../../lib/fx';
import type { FeedPost } from '../../components/PostCard';

interface Ad { id: string; title_ar: string; title_en: string | null; subtitle_ar: string | null; subtitle_en: string | null;
  image_url: string | null; bg_color: string; link_type: string; link_value: string | null; placement: string }

export default function Home() {
  const { tr, pick } = useLang();
  const { profile } = useAuth();
  const nav = useNavigate();
  const cats = useCategories();
  const cities = useCities() ?? [];
  const hoods = useNeighborhoods() ?? [];
  const [loc, setLoc] = useState<Loc>(readLocalLoc);
  const [locOpen, setLocOpen] = useState(false);
  const [q, setQ] = useState('');

  useEffect(() => {
    if (profile && (profile.city_id || profile.lat)) {
      setLoc({ city_id: profile.city_id, neighborhood_id: profile.neighborhood_id, lat: profile.lat, lng: profile.lng, address: profile.address_text });
    }
  }, [profile]);

  const shops = useQuery(() => rpc<NearbyShop[]>('nearby_shops', {
    p_lat: loc.lat, p_lng: loc.lng, p_city_id: loc.city_id, p_neighborhood_id: null, p_limit: 60,
  }), [loc.lat, loc.lng, loc.city_id]);

  const ads = useQuery(async () => {
    const { data } = await supabase.from('advertisements').select('*').in('placement', ['home_banner', 'campaign']).order('sort_order');
    return (data as Ad[]) ?? [];
  }, []);

  const offers = useQuery(() => rpc<FeedPost[]>('get_feed', { p_type: 'offer', p_city_id: loc.city_id, p_limit: 10 }), [loc.city_id]);

  const locLabel = useMemo(() => {
    const h = hoods.find((x) => x.id === loc.neighborhood_id);
    const c = cities.find((x) => x.id === loc.city_id) ?? cities[0];
    return h ? `${pick(h)}، ${pick(c)}` : c ? pick(c) : tr('حدد منطقتك', 'Set your area');
  }, [loc, hoods, cities, pick, tr]);

  const list = shops.data ?? [];
  const featured = list.filter((s) => s.is_featured);
  const inHood = loc.neighborhood_id ? list.filter((s) => s.neighborhood_id === loc.neighborhood_id) : [];

  function openAd(a: Ad) {
    if (a.link_type === 'shop' && a.link_value) nav(`/shop/${a.link_value}`);
    else if (a.link_type === 'category' && a.link_value) nav(`/category/${a.link_value}`);
    else if (a.link_type === 'url' && a.link_value) window.open(a.link_value, '_blank', 'noopener');
  }

  return (
    <div className="page">
      <section className="hero">
        <button className="loc-chip" onClick={() => setLocOpen(true)} style={{ marginBottom: '.7rem' }}>
          <MapPin size={15} /> {locLabel} <ChevronDown size={15} />
        </button>
        <h1 className="hero-greet">{greeting(tr)}{profile?.full_name ? ` ${tr('يا', '')} ${profile.full_name.split(' ')[0]}` : ''}</h1>
        <p>{tr('كل اللي محتاجه... حواليك. اطلب من محلات منطقتك مباشرة.', 'Everything you need, around you. Order directly from local shops.')}</p>
        <form className="search-box" onSubmit={(e) => { e.preventDefault(); nav(`/search?q=${encodeURIComponent(q)}`); }}>
          <Search size={20} />
          <input className="input" value={q} onChange={(e) => setQ(e.target.value)} placeholder={tr('ابحث عن منتج، محل أو خدمة...', 'Search products, shops or services...')} aria-label={tr('بحث', 'Search')} />
        </form>
      </section>

      <InstallBanner />

      {(ads.data?.length ?? 0) > 0 && (
        <div className="hscroll" style={{ marginTop: '1rem' }}>
          {ads.data!.map((a) => (
            <button key={a.id} className="ad" onClick={() => openAd(a)}
              style={{ backgroundColor: a.bg_color, backgroundImage: a.image_url ? `url(${a.image_url})` : undefined }}>
              <Badge tone="warn">{tr('إعلان', 'Ad')}</Badge>
              <b>{pick(a, 'title')}</b>{(a.subtitle_ar || a.subtitle_en) && <span>{pick(a, 'subtitle')}</span>}
            </button>
          ))}
        </div>
      )}

      {(offers.data?.length ?? 0) > 0 && <>
        <div className="section"><h2>🔥 {tr('أحدث العروض', 'Latest offers')}</h2><Link to="/feed?type=offer">{tr('الكل', 'All')}</Link></div>
        <div className="hscroll offers-strip">
          {offers.data!.map((o) => (
            <Link key={o.id} to="/feed?type=offer" className="offer-mini">
              <div className="om-img">{o.images[0] ? <img src={o.images[0]} alt="" loading="lazy" /> : '🔥'}</div>
              <div className="om-body"><b>{o.title ?? o.body}</b><small className="muted">{o.shop_name}</small></div>
            </Link>))}
        </div>
      </>}

      <div className="section"><h2>{tr('الأقسام', 'Categories')}</h2></div>
      {!cats ? <Spinner /> : (
        <div className="cat-grid">
          {cats.map((c) => (
            <Link key={c.id} to={`/category/${c.id}`} className="cat">
              <span className="cat-ic" style={{ background: c.color }}><CategoryIcon name={c.icon} size={26} /></span>
              {pick(c)}
            </Link>
          ))}
        </div>
      )}

      {featured.length > 0 && <>
        <div className="section"><h2>★ {tr('محلات مميزة', 'Featured shops')}</h2></div>
        <div className="list shops-grid">{featured.slice(0, 6).map((s) => <ShopCard key={s.id} s={s} />)}</div>
      </>}

      {inHood.length > 0 && <>
        <div className="section"><h2>{tr('في منطقتك', 'In your neighborhood')}</h2></div>
        <div className="list shops-grid">{inHood.slice(0, 6).map((s) => <ShopCard key={s.id} s={s} />)}</div>
      </>}

      <div className="section"><h2>{loc.lat ? tr('الأقرب ليك', 'Nearest to you') : tr('كل المحلات', 'All shops')}</h2></div>
      <ErrorBox error={shops.error} />
      {shops.loading ? <Spinner /> : list.length === 0 ? (
        <Empty icon={<Store size={34} />} title={tr('لسه مفيش محلات في المنطقة دي', 'No shops in this area yet')}
          hint={tr('عندك محل؟ سجّل وابدأ استقبل طلبات من جيرانك.', 'Own a shop? Register and start receiving orders.')}
          action={<Link className="btn btn-orange" to="/merchant/register">{tr('سجّل محلك', 'Register your shop')}</Link>} />
      ) : (
        <div className="list shops-grid">{list.map((s) => <ShopCard key={s.id} s={s} />)}</div>
      )}

      <div className="card" style={{ marginTop: '1.4rem', background: 'var(--forest)', color: '#fff' }}>
        <div className="row-between">
          <div>
            <h3 style={{ color: '#fff' }}>{tr('عندك محل أو بتقدم خدمة؟', 'Own a shop or offer a service?')}</h3>
            <p style={{ color: '#cfe9dc', margin: 0 }}>{tr('انضم لسوق المنطقة واستقبل طلبات أهل منطقتك.', 'Join and receive orders from your neighborhood.')}</p>
          </div>
          <Link to="/merchant/register" className="btn btn-orange">{tr('سجّل محلك', 'Register your shop')}</Link>
        </div>
      </div>
      <p className="footer-note">© {new Date().getFullYear()} {tr('سوق المنطقة – كوم أمبو، أسوان', 'Souq El Mantka – Kom Ombo, Aswan')}</p>
      {locOpen && <LocationModal open onClose={() => setLocOpen(false)} value={loc} onSaved={setLoc} />}
    </div>
  );
}
