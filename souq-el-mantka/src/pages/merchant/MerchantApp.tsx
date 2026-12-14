import { createContext, useContext } from 'react';
import { Link, Navigate, Route, Routes, useNavigate } from 'react-router-dom';
import { LayoutDashboard, ClipboardList, Package, Tag, Store, BarChart3, Star, CreditCard, Megaphone } from 'lucide-react';
import { supabase, must } from '../../lib/supabase';
import { useLang } from '../../lib/i18n';
import { useAuth } from '../../lib/auth';
import { useQuery } from '../../lib/data';
import type { Shop } from '../../lib/types';
import { DashLayout } from '../../components/Layout';
import { Spinner } from '../../components/ui';
import { useLiveOrders } from './useLiveOrders';
import { getActAs, setActAs } from '../../lib/actAs';
import Overview from './Overview';
import MerchantOrders from './MerchantOrders';
import Products from './Products';
import Offers from './Offers';
import StoreSettings from './StoreSettings';
import Reports from './Reports';
import Reviews from './Reviews';
import Subscription from './Subscription';
import Posts from './Posts';

interface Merchant { id: string; owner_name: string; phone: string; status: string; backup_phone?: string | null }
interface Ctx { merchant: Merchant; shop: Shop; reloadShop: () => Promise<void>; live: ReturnType<typeof useLiveOrders> }
const MCtx = createContext<Ctx>(null as unknown as Ctx);
export const useMerchant = () => useContext(MCtx);

export default function MerchantApp() {
  const { tr } = useLang();
  const { session, hasRole } = useAuth();
  const nav0 = useNavigate();
  // super admin managing someone else's shop (picked from Admin > Shops)
  const actAs = hasRole('super_admin') ? getActAs() : null;
  const q = useQuery(async () => {
    if (actAs) {
      const s = must(await supabase.from('shops').select('*, is_open_now').eq('id', actAs.id).maybeSingle()) as Shop | null;
      const m = s ? must(await supabase.from('merchants').select('id,owner_name,phone,status,backup_phone').eq('id', s.merchant_id).maybeSingle()) as Merchant | null : null;
      if (s && m) return { merchant: m, shop: s };
      setActAs(null); // shop deleted: fall back to the admin's own shop
    }
    const m = must(await supabase.from('merchants').select('id,owner_name,phone,status,backup_phone').eq('user_id', session!.user.id).maybeSingle()) as Merchant | null;
    if (!m) return null;
    const s = must(await supabase.from('shops').select('*, is_open_now').eq('merchant_id', m.id).order('created_at').limit(1).maybeSingle()) as Shop | null;
    return s ? { merchant: m, shop: s } : null;
  }, [session?.user.id, actAs?.id]);
  const live = useLiveOrders(q.data?.shop.id ?? null);

  if (q.loading) return <Spinner />;
  if (!q.data) return <Navigate to={hasRole('super_admin') && !hasRole('merchant') ? '/admin/shops' : '/merchant/register'} replace />;
  const { shop, merchant } = q.data;
  const acting = !!actAs && actAs.id === shop.id;
  const leave = () => { setActAs(null); nav0('/admin/shops'); };
  const nav = [
    { to: '/merchant', end: true, label: tr('الرئيسية', 'Overview'), icon: <LayoutDashboard size={18} /> },
    { to: '/merchant/orders', label: tr('الطلبات', 'Orders'), icon: <ClipboardList size={18} />, count: live.waiting.length },
    { to: '/merchant/products', label: tr('المنتجات والمخزون', 'Products & stock'), icon: <Package size={18} /> },
    { to: '/merchant/posts', label: tr('المنشورات والعروض', 'Posts & promotions'), icon: <Megaphone size={18} /> },
    { to: '/merchant/offers', label: tr('الكوبونات والخصومات', 'Coupons & discounts'), icon: <Tag size={18} /> },
    { to: '/merchant/store', label: tr('بيانات المحل', 'Store settings'), icon: <Store size={18} /> },
    { to: '/merchant/reports', label: tr('تقارير المبيعات', 'Sales reports'), icon: <BarChart3 size={18} /> },
    { to: '/merchant/reviews', label: tr('التقييمات', 'Reviews'), icon: <Star size={18} /> },
    { to: '/merchant/subscription', label: tr('الاشتراك', 'Subscription'), icon: <CreditCard size={18} /> },
  ];

  async function toggleOpen() {
    await supabase.from('shops').update({ is_open: !shop.is_open }).eq('id', shop.id);
    q.reload(true);
  }

  return (
    <MCtx.Provider value={{ merchant, shop, reloadShop: () => q.reload(true), live }}>
      <DashLayout section={tr('لوحة التاجر', 'Merchant dashboard')} title={shop.name} nav={nav}
        actions={shop.status === 'approved' && (
          <button className={`pill-switch ${shop.is_open ? 'on' : 'off'}`} onClick={toggleOpen} title={tr('حالة المحل', 'Shop status')}>
            {shop.is_open ? tr('● مفتوح', '● Open') : tr('● مقفول', '● Closed')}
          </button>)}>
        {acting && <div className="act-as-bar">
          <span>🛠️ {tr(`إنت داخل كمدير على محل "${shop.name}" — أي تعديل هنا بيتحفظ للمحل ده بالظبط زي صاحبه.`, `Admin mode: you are managing "${shop.name}" as its owner.`)}
            <small style={{ display: 'block', opacity: .85 }}>{tr(`صاحب المحل: ${merchant.owner_name}`, `Owner: ${merchant.owner_name}`)}</small></span>
          <button className="btn btn-sm" onClick={leave}>{tr('خروج من المحل', 'Leave shop')}</button>
        </div>}
        {shop.status === 'pending' && <div className="alert alert-warn">{tr('محلك قيد المراجعة. جهّز منتجاتك دلوقتي، والمحل هيظهر للعملاء أول ما يتم التفعيل.', 'Your shop is under review. Prepare your products; it will be visible once approved.')}
          {hasRole('super_admin') && <div style={{ marginTop: '.5rem' }}><Link to="/admin/shops" className="btn btn-orange btn-sm">✅ {tr('انت المدير: وافق على المحل دلوقتي', "You're the admin: approve it now")}</Link></div>}</div>}
        {shop.status === 'rejected' && <div className="alert alert-danger">{tr('تم رفض طلب المحل', 'Shop registration rejected')}{shop.status_reason ? `: ${shop.status_reason}` : ''}</div>}
        {shop.status === 'suspended' && <div className="alert alert-danger">{tr('المحل موقوف مؤقتاً', 'Shop suspended')}{shop.status_reason ? `: ${shop.status_reason}` : ''}</div>}
        <Routes>
          <Route index element={<Overview />} />
          <Route path="orders" element={<MerchantOrders />} />
          <Route path="products" element={<Products />} />
          <Route path="posts" element={<Posts />} />
          <Route path="offers" element={<Offers />} />
          <Route path="store" element={<StoreSettings />} />
          <Route path="reports" element={<Reports />} />
          <Route path="reviews" element={<Reviews />} />
          <Route path="subscription" element={<Subscription />} />
          <Route path="*" element={<Navigate to="/merchant" replace />} />
        </Routes>
      </DashLayout>
    </MCtx.Provider>
  );
}
