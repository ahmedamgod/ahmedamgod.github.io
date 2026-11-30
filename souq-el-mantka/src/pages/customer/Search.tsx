import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Search as SearchIcon } from 'lucide-react';
import { supabase, rpc } from '../../lib/supabase';
import { useLang } from '../../lib/i18n';
import { readLocalLoc, useQuery } from '../../lib/data';
import type { NearbyShop, Product } from '../../lib/types';
import { Empty, Spinner, Tabs } from '../../components/ui';
import { ShopCard } from '../../components/ShopCard';
import { ProductRow } from '../../components/ProductRow';

type P = Product & { shops: { id: string; name: string; status: string } };

export default function Search() {
  const { tr } = useLang();
  const [params, setParams] = useSearchParams();
  const q = params.get('q') ?? '';
  const [text, setText] = useState(q);
  const [tab, setTab] = useState<'products' | 'shops'>('products');
  const nav = useNavigate();
  useEffect(() => setText(q), [q]);
  const loc = readLocalLoc();

  const res = useQuery(async () => {
    if (q.trim().length < 2) return { shops: [] as NearbyShop[], products: [] as P[] };
    const safe = q.replace(/[%_,()]/g, ' ').trim();
    const [shops, products] = await Promise.all([
      rpc<NearbyShop[]>('nearby_shops', { p_lat: loc.lat, p_lng: loc.lng, p_search: safe, p_limit: 40 }),
      supabase.from('products').select('*, shops!inner(id,name,status), product_images(id,url,sort_order), inventory(quantity,low_stock_threshold)')
        .eq('is_deleted', false).eq('shops.status', 'approved')
        .or(`name.ilike.%${safe}%,name_en.ilike.%${safe}%,description.ilike.%${safe}%`)
        .order('is_sponsored', { ascending: false }).limit(60),
    ]);
    if (products.error) throw new Error(products.error.message);
    return { shops, products: (products.data as P[]) ?? [] };
  }, [q]);

  return (
    <div className="page page-narrow">
      <form className="search-box card" style={{ padding: '.3rem' }} onSubmit={(e) => { e.preventDefault(); setParams({ q: text }); }}>
        <SearchIcon size={20} />
        <input className="input" autoFocus value={text} onChange={(e) => setText(e.target.value)}
          placeholder={tr('ابحث عن منتج، محل أو خدمة...', 'Search products, shops or services...')} aria-label={tr('بحث', 'Search')} />
      </form>
      <div style={{ height: '.8rem' }} />
      {q.trim().length < 2 ? <Empty icon={<SearchIcon size={32} />} title={tr('اكتب كلمتين للبحث', 'Type at least 2 letters')} hint={tr('مثلاً: عيش، صيدلية، شاحن', 'e.g. bread, pharmacy, charger')} />
        : res.loading ? <Spinner /> : (
          <>
            <Tabs value={tab} onChange={setTab} items={[
              { id: 'products', label: tr('منتجات', 'Products'), count: res.data?.products.length },
              { id: 'shops', label: tr('محلات وخدمات', 'Shops & services'), count: res.data?.shops.length },
            ]} />
            {tab === 'shops' ? (
              res.data!.shops.length ? <div className="list">{res.data!.shops.map((s) => <ShopCard key={s.id} s={s} />)}</div>
                : <Empty title={tr('مفيش محلات مطابقة', 'No matching shops')} />
            ) : res.data!.products.length ? (
              <div className="list">
                {res.data!.products.map((p) => (
                  <div key={p.id} onClick={(e) => { if ((e.target as HTMLElement).closest('button')) return; nav(`/shop/${p.shop_id}`); }} style={{ cursor: 'pointer' }}>
                    <ProductRow p={p} shop={p.shops} canOrder={false} showShop />
                  </div>
                ))}
              </div>
            ) : <Empty title={tr('مفيش منتجات مطابقة', 'No matching products')} />}
          </>
        )}
    </div>
  );
}
