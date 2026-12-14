import { lazy, Suspense } from 'react';
import { HashRouter, Navigate, Route, Routes } from 'react-router-dom';
import { isConfigured } from './lib/supabase';
import { useLang } from './lib/i18n';
import { CustomerLayout, RequireRole, useUnlockAudioOnce, Logo } from './components/Layout';
import { Spinner } from './components/ui';
import { UpdateBar } from './components/UpdateBar';
import { useRememberWorkspace } from './lib/workspace';
import Home from './pages/customer/Home';
import Login from './pages/auth/Login';
import Welcome from './pages/Welcome';

// code-split the heavier areas
const Search = lazy(() => import('./pages/customer/Search'));
const Feed = lazy(() => import('./pages/customer/Feed'));
const Category = lazy(() => import('./pages/customer/Category'));
const Shop = lazy(() => import('./pages/customer/Shop'));
const Cart = lazy(() => import('./pages/customer/Cart'));
const Orders = lazy(() => import('./pages/customer/Orders'));
const OrderDetail = lazy(() => import('./pages/customer/OrderDetail'));
const Account = lazy(() => import('./pages/customer/Account'));
const Favorites = lazy(() => import('./pages/customer/Favorites'));
const Notifications = lazy(() => import('./pages/customer/Notifications'));
const Support = lazy(() => import('./pages/customer/Support'));
const MerchantRegister = lazy(() => import('./pages/merchant/MerchantRegister'));
const MerchantApp = lazy(() => import('./pages/merchant/MerchantApp'));
const ControlCenter = lazy(() => import('./pages/control/ControlCenter'));
const AdminApp = lazy(() => import('./pages/admin/AdminApp'));
const CourierApp = lazy(() => import('./pages/courier/CourierApp'));

function SetupRequired() {
  const { tr } = useLang();
  return (
    <div className="page notice-setup">
      <div className="card">
        <div style={{ background: 'var(--forest)', padding: '1rem', borderRadius: 14, marginBottom: '1rem' }}><Logo /></div>
        <h2>{tr('التطبيق محتاج إعداد Supabase', 'Supabase configuration required')}</h2>
        <p>{tr('مفيش اتصال بقاعدة بيانات لسه. التطبيق مش بيعرض بيانات وهمية.', 'No database connection is configured yet. The app never shows fake data.')}</p>
        <ol>
          <li>{tr('اعمل مشروع على supabase.com', 'Create a project on supabase.com')}</li>
          <li>{tr('نفذ ملفات supabase/migrations ثم supabase/seed.sql', 'Run supabase/migrations then supabase/seed.sql')}</li>
          <li>{tr('انسخ .env.example إلى .env وحط VITE_SUPABASE_URL و VITE_SUPABASE_ANON_KEY', 'Copy .env.example to .env and set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY')}</li>
          <li>{tr('أعد البناء: npm run build', 'Rebuild: npm run build')}</li>
        </ol>
        <p className="muted">{tr('التفاصيل الكاملة في docs/SETUP.md', 'Full details in docs/SETUP.md')}</p>
      </div>
    </div>
  );
}

function RememberWorkspace() { useRememberWorkspace(); return null; }

export default function App() {
  useUnlockAudioOnce();
  if (!isConfigured) return <SetupRequired />;
  return (
    <HashRouter>
      <UpdateBar />
      <RememberWorkspace />
      <Suspense fallback={<Spinner />}>
        <Routes>
          <Route path="/login" element={<Login />} />
          <Route path="/welcome" element={<Welcome />} />
          <Route element={<CustomerLayout />}>
            <Route path="/" element={<Home />} />
            <Route path="/search" element={<Search />} />
            <Route path="/feed" element={<Feed />} />
            <Route path="/category/:id" element={<Category />} />
            <Route path="/shop/:id" element={<Shop />} />
            <Route path="/cart" element={<Cart />} />
            <Route path="/orders" element={<RequireRole><Orders /></RequireRole>} />
            <Route path="/orders/:id" element={<RequireRole><OrderDetail /></RequireRole>} />
            <Route path="/account" element={<RequireRole><Account /></RequireRole>} />
            <Route path="/favorites" element={<RequireRole><Favorites /></RequireRole>} />
            <Route path="/notifications" element={<RequireRole><Notifications /></RequireRole>} />
            <Route path="/support" element={<RequireRole><Support /></RequireRole>} />
            <Route path="/merchant/register" element={<RequireRole><MerchantRegister /></RequireRole>} />
          </Route>
          <Route path="/merchant/*" element={<RequireRole roles={['merchant', 'super_admin']}><MerchantApp /></RequireRole>} />
          <Route path="/control" element={<RequireRole roles={['support', 'super_admin']}><ControlCenter /></RequireRole>} />
          <Route path="/courier" element={<RequireRole roles={['courier']}><CourierApp /></RequireRole>} />
          <Route path="/admin/*" element={<RequireRole roles={['super_admin']}><AdminApp /></RequireRole>} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Suspense>
    </HashRouter>
  );
}
