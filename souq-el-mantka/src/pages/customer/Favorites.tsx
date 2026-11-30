import { Heart } from 'lucide-react';
import { Link } from 'react-router-dom';
import { supabase, must } from '../../lib/supabase';
import { useLang } from '../../lib/i18n';
import { useAuth } from '../../lib/auth';
import { useQuery } from '../../lib/data';
import type { NearbyShop } from '../../lib/types';
import { Empty, Spinner } from '../../components/ui';
import { ShopCard } from '../../components/ShopCard';

export default function Favorites() {
  const { tr } = useLang();
  const { session } = useAuth();
  const q = useQuery(async () => {
    const rows = must(await supabase.from('favorites').select('shops(*, is_open_now)').eq('customer_id', session!.user.id).order('created_at', { ascending: false })) as unknown as { shops: any }[];
    return rows.filter((r) => r.shops).map((r) => ({ ...r.shops, open_now: r.shops.is_open_now, distance_km: null, is_featured: false })) as NearbyShop[];
  }, [session?.user.id]);
  return (
    <div className="page page-narrow">
      <h1>{tr('المحلات المفضلة', 'Favorite shops')}</h1>
      {q.loading ? <Spinner /> : !q.data?.length ? <Empty icon={<Heart size={32} />} title={tr('مفيش محلات مفضلة لسه', 'No favorites yet')} hint={tr('اضغط ♥ في صفحة أي محل', 'Tap ♥ on any shop page')} action={<Link to="/" className="btn">{tr('تصفح', 'Browse')}</Link>} />
        : <div className="list">{q.data.map((s) => <ShopCard key={s.id} s={s} />)}</div>}
    </div>
  );
}
