import { Link } from 'react-router-dom';
import { Users, Store, Clock, AlertTriangle, ClipboardList, XCircle, Wallet, CreditCard, Percent, MessageSquareWarning, Gauge, Headphones, Tags, MapPin, Package, Megaphone, Newspaper, BarChart3, Settings, ScrollText, UserCog, Bike } from 'lucide-react';
import { useLang } from '../../lib/i18n';
import { money, num } from '../../lib/format';
import { Bars, Spinner, StatCard } from '../../components/ui';

export default function AdminOverview({ stats: s, loading }: { stats: any; loading: boolean }) {
  const { tr, lang } = useLang();
  if (loading || !s) return <Spinner />;
  const tools: [string, string, string, JSX.Element, string, number?][] = [
    ['/admin/shops', tr('المحلات والموافقات', 'Shops & approvals'), tr('وافق، ارفض، أوقف، احذف، عمولة وتمييز', 'Approve, suspend, delete, commission'), <Store size={20} />, '#2E8B57', s.pending_shops],
    ['/admin/orders', tr('الطلبات', 'Orders'), tr('كل الطلبات، إلغاء إداري، التفاصيل', 'All orders, admin cancel'), <ClipboardList size={20} />, '#0EA5E9', s.orders_escalated],
    ['/control', tr('مركز متابعة الطلبات', 'Order Control Center'), tr('الطلبات المتأخرة والاتصال بالمحلات', 'Delayed orders & calls'), <Headphones size={20} />, '#EF4444'],
    ['/admin/couriers', tr('الطيارين (الدليفري)', 'Couriers'), tr('إضافة طيارين، حساباتهم، العملاء اللي بيرفضوا', 'Couriers, cash, refusing customers'), <Bike size={20} />, '#F97316'],
    ['/control?view=delivery', tr('توزيع التوصيل', 'Dispatch'), tr('كلّف طيار بكل أوردر', 'Assign a courier to each order'), <Bike size={20} />, '#0F766E'],
    ['/admin/users', tr('المستخدمين', 'Users'), tr('بحث، صلاحيات، إيقاف حسابات', 'Search, roles, suspend'), <Users size={20} />, '#6366F1'],
    ['/admin/employees', tr('الموظفين', 'Employees'), tr('موظفين المتابعة والمشرفين', 'Support staff & supervisors'), <UserCog size={20} />, '#14B8A6'],
    ['/admin/categories', tr('الأقسام', 'Categories'), tr('أقسام السوق وترتيبها', 'Marketplace categories'), <Tags size={20} />, '#F59E0B'],
    ['/admin/locations', tr('المدن والمناطق', 'Cities & areas'), tr('المناطق اللي بنخدمها', 'Areas we serve'), <MapPin size={20} />, '#22C55E'],
    ['/admin/products', tr('المنتجات', 'Products'), tr('مراجعة، إخفاء، منتجات ممولة', 'Moderate, sponsor'), <Package size={20} />, '#8B5CF6'],
    ['/admin/money', tr('الاشتراكات والعمولات', 'Subscriptions & commissions'), tr('تفعيل اشتراكات، تحصيل، الباقات', 'Activate, collect, plans'), <Wallet size={20} />, '#123C32', s.pending_subscriptions],
    ['/admin/marketing', tr('الإعلانات والعروض', 'Ads & promotions'), tr('بانرات وكوبونات للمنصة', 'Banners & coupons'), <Megaphone size={20} />, '#EC4899'],
    ['/admin/content', tr('المحتوى والمنشورات', 'Content & posts'), tr('مراجعة منشورات وتعليقات "اكتشف"', 'Moderate posts & comments'), <Newspaper size={20} />, '#64748B'],
    ['/admin/reports', tr('التقارير والأداء', 'Reports'), tr('سرعة رد المحلات وأداء الموظفين', 'Shop response & staff'), <BarChart3 size={20} />, '#0EA5E9'],
    ['/admin/tickets', tr('الشكاوى', 'Complaints'), tr('شكاوى واستفسارات العملاء', 'Customer tickets'), <MessageSquareWarning size={20} />, '#EF4444', s.complaints_open],
    ['/admin/settings', tr('الإعدادات', 'Settings'), tr('توقيتات المتابعة، العمولة، الأسعار', 'Timers, commission, prices'), <Settings size={20} />, '#475569'],
    ['/admin/audit', tr('سجل التدقيق', 'Audit log'), tr('كل إجراء إداري اتعمل', 'Every admin action'), <ScrollText size={20} />, '#78716C'],
  ];
  return (
    <div>
      <h2 style={{ marginTop: 0 }}>{tr('أدوات الإدارة', 'Admin tools')}</h2>
      <div className="admin-tools" style={{ marginTop: 0, marginBottom: '1.2rem' }}>
        {tools.map(([to, label, hint, icon, color, count]) => (
          <Link key={to} to={to} className="admin-tool">
            <span className="ic" style={{ background: color }}>{icon}</span>
            <span style={{ flex: 1, minWidth: 0 }}><b>{label}</b><small>{hint}</small></span>
            {!!count && <span className="side-count">{count}</span>}
          </Link>))}
      </div>
      <h2>{tr('الإحصائيات', 'Statistics')}</h2>
      <div className="stats">
        <StatCard label={tr('العملاء', 'Customers')} value={num(s.customers, lang)} icon={<Users />} />
        <StatCard label={tr('التجار', 'Merchants')} value={num(s.merchants, lang)} icon={<Store />} />
        <StatCard label={tr('محلات نشطة', 'Active shops')} value={num(s.active_shops, lang)} icon={<Store />} tone="info" />
        <StatCard label={tr('في انتظار الموافقة', 'Pending approvals')} value={num(s.pending_shops, lang)} icon={<Clock />} tone="warn" />
        <StatCard label={tr('إجمالي الطلبات', 'Total orders')} value={num(s.orders_total, lang)} icon={<ClipboardList />} hint={tr(`النهارده ${num(s.orders_today, lang)}`, `${s.orders_today} today`)} />
        <StatCard label={tr('طلبات معلقة', 'Pending orders')} value={num(s.orders_pending, lang)} icon={<Clock />} tone="warn" />
        <StatCard label={tr('طلبات متأخرة/مُصعّدة', 'Delayed / escalated')} value={`${num(s.orders_delayed, lang)} / ${num(s.orders_escalated, lang)}`} icon={<AlertTriangle />} tone="danger" />
        <StatCard label={tr('ملغاة / مرفوضة', 'Cancelled / rejected')} value={`${num(s.orders_cancelled, lang)} / ${num(s.orders_rejected, lang)}`} icon={<XCircle />} tone="danger" />
        <StatCard label={tr('إجمالي المبيعات', 'Total sales')} value={money(s.total_sales, lang)} icon={<Wallet />} hint={tr(`30 يوم: ${money(s.sales_30d, lang)}`, `30d: ${money(s.sales_30d, lang)}`)} />
        <StatCard label={tr('إيراد الاشتراكات', 'Subscription revenue')} value={money(s.subscription_revenue, lang)} icon={<CreditCard />} />
        <StatCard label={tr('العمولات (مستحقة/محصلة)', 'Commission (due / collected)')} value={`${money(s.commission_due, lang)} / ${money(s.commission_collected, lang)}`} icon={<Percent />} />
        <StatCard label={tr('إيراد الإعلانات', 'Ads revenue')} value={money(s.ads_revenue, lang)} icon={<CreditCard />} />
        <StatCard label={tr('شكاوى مفتوحة', 'Open complaints')} value={`${num(s.complaints_open, lang)} / ${num(s.complaints_total, lang)}`} icon={<MessageSquareWarning />} tone="warn" />
        <StatCard label={tr('متوسط رد التجار (30ي)', 'Avg merchant response (30d)')} value={s.avg_response_seconds_30d != null ? `${num(Math.round(s.avg_response_seconds_30d), lang)} ${tr('ث', 's')}` : '—'} icon={<Gauge />} hint={tr(`نسبة التصعيد ${s.escalation_rate_30d ?? 0}%`, `Escalation rate ${s.escalation_rate_30d ?? 0}%`)} />
        <StatCard label={tr('موظفين متابعة نشطين', 'Active support staff')} value={num(s.support_employees, lang)} icon={<Headphones />} tone="info" />
      </div>
      <div className="grid-2 stack-sm">
        <div className="card" style={{ marginTop: 0 }}><h3>{tr('الطلبات اليومية (14 يوم)', 'Daily orders (14 days)')}</h3>
          <Bars label={tr('عدد الطلبات', 'Orders')} data={(s.daily ?? []).map((d: any) => ({ label: d.day.slice(8, 10), value: Number(d.orders) }))} /></div>
        <div className="card" style={{ marginTop: 0 }}><h3>{tr('المبيعات اليومية', 'Daily sales')}</h3>
          <Bars label={tr('ج.م', 'EGP')} data={(s.daily ?? []).map((d: any) => ({ label: d.day.slice(8, 10), value: Number(d.sales) }))} valueFmt={(n) => String(Math.round(n))} /></div>
      </div>
      <div className="grid-2 stack-sm">
        <div className="card"><h3>{tr('الطلبات حسب الحالة', 'Orders by status')}</h3>
          {Object.entries(s.by_status ?? {}).map(([k, v]) => <div className="kv" key={k}><span>{k}</span><b>{String(v)}</b></div>)}</div>
        <div className="card"><h3>{tr('المحلات حسب القسم', 'Shops by category')}</h3>
          {(s.by_category ?? []).map((c: any) => <div className="kv" key={c.name}><span>{lang === 'en' ? c.name_en : c.name}</span><b>{c.shops}</b></div>)}</div>
      </div>
      <div className="row" style={{ marginTop: '1rem' }}>
        {s.pending_shops > 0 && <Link to="/admin/shops" className="btn btn-orange">{tr(`راجع ${s.pending_shops} محل جديد`, `Review ${s.pending_shops} new shops`)}</Link>}
        {s.orders_escalated > 0 && <Link to="/control" className="btn btn-danger">{tr(`${s.orders_escalated} طلب مُصعّد`, `${s.orders_escalated} escalated orders`)}</Link>}
        {s.pending_subscriptions > 0 && <Link to="/admin/money" className="btn btn-soft">{tr(`${s.pending_subscriptions} اشتراك في انتظار التفعيل`, `${s.pending_subscriptions} subscriptions pending`)}</Link>}
      </div>
    </div>
  );
}
