import { Link } from 'react-router-dom';
import { Bike, MapPin, Store } from 'lucide-react';
import { useLang } from '../lib/i18n';
import { money } from '../lib/format';
import type { NearbyShop } from '../lib/types';
import { Badge, Stars } from './ui';

export function ShopCard({ s }: { s: NearbyShop }) {
  const { tr, lang } = useLang();
  return (
    <Link to={`/shop/${s.id}`} className="shop-card">
      <div className="shop-logo">{s.logo_url ? <img src={s.logo_url} alt="" loading="lazy" /> : <Store size={30} />}</div>
      <div style={{ minWidth: 0 }}>
        <h3>{lang === 'en' && s.name_en ? s.name_en : s.name}</h3>
        <div className="shop-meta">
          <span className={`open-dot ${s.open_now ? '' : 'closed'}`}>{s.open_now ? tr('مفتوح', 'Open') : tr('مقفول', 'Closed')}</span>
          {s.rating_count > 0 && <Stars value={s.rating_avg} count={s.rating_count} />}
          {s.distance_km !== null && <span><MapPin size={12} /> {s.distance_km < 1 ? `${Math.round(s.distance_km * 1000)} ${tr('م', 'm')}` : `${s.distance_km.toFixed(1)} ${tr('كم', 'km')}`}</span>}
        </div>
        <div className="shop-meta">
          {s.offers_delivery && <span><Bike size={12} /> {s.delivery_from ? tr(`من ${money(s.delivery_fee, lang)}`, `from ${money(s.delivery_fee, lang)}`) : Number(s.delivery_fee) > 0 ? money(s.delivery_fee, lang) : tr('توصيل مجاني', 'Free delivery')}</span>}
          {s.offers_pickup && <span>{tr('استلام من المحل', 'Pickup')}</span>}
          {Number(s.min_order) > 0 && <span>{tr('حد أدنى', 'Min')} {money(s.min_order, lang)}</span>}
        </div>
      </div>
      {s.is_featured && <span className="feat-tag"><Badge tone="warn">★ {tr('مميز', 'Featured')}</Badge></span>}
    </Link>
  );
}
