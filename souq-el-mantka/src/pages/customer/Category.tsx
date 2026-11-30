import { useMemo, useState } from 'react';
import { useParams } from 'react-router-dom';
import { rpc } from '../../lib/supabase';
import { useLang } from '../../lib/i18n';
import { readLocalLoc, useCategories, useQuery } from '../../lib/data';
import type { NearbyShop } from '../../lib/types';
import { CategoryIcon, Empty, ErrorBox, Spinner } from '../../components/ui';
import { ShopCard } from '../../components/ShopCard';

export default function Category() {
  const { id } = useParams();
  const { tr, pick } = useLang();
  const cats = useCategories() ?? [];
  const cat = cats.find((c) => String(c.id) === id);
  const loc = readLocalLoc();
  const [openOnly, setOpenOnly] = useState(false);
  const [delivery, setDelivery] = useState(false);
  const res = useQuery(() => rpc<NearbyShop[]>('nearby_shops', {
    p_lat: loc.lat, p_lng: loc.lng, p_city_id: loc.city_id, p_category_id: Number(id), p_limit: 100,
  }), [id]);
  const list = useMemo(() => (res.data ?? []).filter((s) => (!openOnly || s.open_now) && (!delivery || s.offers_delivery)), [res.data, openOnly, delivery]);

  return (
    <div className="page page-narrow">
      <div className="row" style={{ marginBottom: '1rem' }}>
        {cat && <span className="cat-ic" style={{ background: cat.color }}><CategoryIcon name={cat.icon} size={26} /></span>}
        <h1 style={{ margin: 0 }}>{cat ? pick(cat) : '…'}</h1>
      </div>
      <div className="row" style={{ marginBottom: '.8rem' }}>
        <label className="check"><input type="checkbox" checked={openOnly} onChange={(e) => setOpenOnly(e.target.checked)} />{tr('المفتوح دلوقتي', 'Open now')}</label>
        <label className="check"><input type="checkbox" checked={delivery} onChange={(e) => setDelivery(e.target.checked)} />{tr('بيوصّل', 'Delivers')}</label>
      </div>
      <ErrorBox error={res.error} />
      {res.loading ? <Spinner /> : list.length ? <div className="list">{list.map((s) => <ShopCard key={s.id} s={s} />)}</div>
        : <Empty title={tr('مفيش محلات في القسم ده لسه', 'No shops in this category yet')} />}
    </div>
  );
}
