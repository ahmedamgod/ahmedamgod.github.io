import { Navigate, Route, Routes } from 'react-router-dom';
import { LayoutDashboard, Store, Users, Headphones, Tags, MapPin, Package, ClipboardList, Wallet, Megaphone, Settings, BarChart3, MessageSquareWarning, ScrollText, Newspaper, Bike } from 'lucide-react';
import { rpc } from '../../lib/supabase';
import { useLang } from '../../lib/i18n';
import { useQuery } from '../../lib/data';
import { DashLayout } from '../../components/Layout';
import AdminOverview from './AdminOverview';
import AdminShops from './AdminShops';
import { AdminUsers, AdminEmployees } from './AdminUsers';
import { AdminCategories, AdminLocations, AdminProducts } from './AdminCatalog';
import AdminOrders from './AdminOrders';
import AdminMoney from './AdminMoney';
import AdminMarketing from './AdminMarketing';
import AdminSettings from './AdminSettings';
import AdminReports from './AdminReports';
import AdminContent from './AdminContent';
import AdminCouriers from './AdminCouriers';
import { AdminTickets, AdminAudit } from './AdminMisc';

export default function AdminApp() {
  const { tr } = useLang();
  const stats = useQuery(() => rpc<any>('admin_dashboard'), []);
  const s = stats.data ?? {};
  const nav = [
    { to: '/admin', end: true, label: tr('نظرة عامة', 'Overview'), icon: <LayoutDashboard size={18} /> },
    { to: '/admin/shops', label: tr('المحلات والموافقات', 'Shops & approvals'), icon: <Store size={18} />, count: s.pending_shops },
    { to: '/admin/orders', label: tr('الطلبات', 'Orders'), icon: <ClipboardList size={18} />, count: s.orders_escalated },
    { to: '/control', label: tr('مركز متابعة الطلبات', 'Order Control Center'), icon: <Headphones size={18} /> },
    { to: '/admin/couriers', label: tr('الطيارين (الدليفري)', 'Couriers'), icon: <Bike size={18} /> },
    { to: '/admin/users', label: tr('المستخدمين', 'Users'), icon: <Users size={18} /> },
    { to: '/admin/employees', label: tr('الموظفين والصلاحيات', 'Employees & permissions'), icon: <Headphones size={18} /> },
    { to: '/admin/categories', label: tr('الأقسام', 'Categories'), icon: <Tags size={18} /> },
    { to: '/admin/locations', label: tr('المدن والمناطق', 'Cities & areas'), icon: <MapPin size={18} /> },
    { to: '/admin/products', label: tr('المنتجات', 'Products'), icon: <Package size={18} /> },
    { to: '/admin/money', label: tr('الاشتراكات والعمولات', 'Subscriptions & commissions'), icon: <Wallet size={18} />, count: s.pending_subscriptions },
    { to: '/admin/content', label: tr('المحتوى والمنشورات', 'Content & posts'), icon: <Newspaper size={18} /> },
    { to: '/admin/marketing', label: tr('الإعلانات والعروض', 'Ads & promotions'), icon: <Megaphone size={18} /> },
    { to: '/admin/reports', label: tr('التقارير والأداء', 'Reports & performance'), icon: <BarChart3 size={18} /> },
    { to: '/admin/tickets', label: tr('الشكاوى', 'Complaints'), icon: <MessageSquareWarning size={18} />, count: s.complaints_open },
    { to: '/admin/settings', label: tr('الإعدادات', 'Settings'), icon: <Settings size={18} /> },
    { to: '/admin/audit', label: tr('سجل التدقيق', 'Audit log'), icon: <ScrollText size={18} /> },
  ];
  return (
    <DashLayout section={tr('الإدارة', 'Administration')} title={tr('لوحة الإدارة', 'Admin dashboard')} nav={nav}>
      <Routes>
        <Route index element={<AdminOverview stats={stats.data} loading={stats.loading} />} />
        <Route path="shops" element={<AdminShops onChange={() => stats.reload(true)} />} />
        <Route path="orders" element={<AdminOrders />} />
        <Route path="couriers" element={<AdminCouriers />} />
        <Route path="users" element={<AdminUsers />} />
        <Route path="employees" element={<AdminEmployees />} />
        <Route path="categories" element={<AdminCategories />} />
        <Route path="locations" element={<AdminLocations />} />
        <Route path="products" element={<AdminProducts />} />
        <Route path="money" element={<AdminMoney onChange={() => stats.reload(true)} />} />
        <Route path="content" element={<AdminContent />} />
        <Route path="marketing" element={<AdminMarketing />} />
        <Route path="reports" element={<AdminReports />} />
        <Route path="tickets" element={<AdminTickets />} />
        <Route path="settings" element={<AdminSettings />} />
        <Route path="audit" element={<AdminAudit />} />
        <Route path="*" element={<Navigate to="/admin" replace />} />
      </Routes>
    </DashLayout>
  );
}
