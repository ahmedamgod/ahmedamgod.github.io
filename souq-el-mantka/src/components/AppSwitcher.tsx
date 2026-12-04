import { useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { LayoutGrid, ShoppingBag, Store, Headphones, ShieldCheck, Check, Bike } from 'lucide-react';
import { useAuth } from '../lib/auth';
import { useLang } from '../lib/i18n';
import { Modal } from './ui';
import { saveWorkspace } from '../lib/workspace';
import { getActAs } from '../lib/actAs';

/** One obvious button to move between the customer app and the work dashboards. */
export function AppSwitcher({ light, withLabel }: { light?: boolean; withLabel?: boolean }) {
  const { hasRole } = useAuth();
  const { tr } = useLang();
  const nav = useNavigate();
  const loc = useLocation();
  const [open, setOpen] = useState(false);
  const apps = [
    { id: 'customer', to: '/', icon: <ShoppingBag size={26} />, label: tr('تطبيق العملاء', 'Customer app'), hint: tr('تسوّق واطلب من المحلات', 'Shop and order'), show: true, color: '#2E8B57' },
    { id: 'merchant', to: '/merchant', icon: <Store size={26} />, label: tr('لوحة التاجر', 'Merchant dashboard'), hint: tr('الطلبات والمنتجات والمنيو', 'Orders, products, menu'), show: hasRole('merchant') || (hasRole('super_admin') && !!getActAs()), color: '#F59E0B' },
    { id: 'courier', to: '/courier', icon: <Bike size={26} />, label: tr('تطبيق الطيار', 'Courier app'), hint: tr('الأوردرات اللي معاك وحسابك', 'Your deliveries and cash'), show: hasRole('courier'), color: '#14B8A6' },
    { id: 'control', to: '/control', icon: <Headphones size={26} />, label: tr('مركز متابعة الطلبات', 'Order Control Center'), hint: tr('الطلبات المتأخرة والاتصال بالمحلات', 'Delayed orders & calls'), show: hasRole('support') || hasRole('super_admin'), color: '#0EA5E9' },
    { id: 'admin', to: '/admin', icon: <ShieldCheck size={26} />, label: tr('لوحة الإدارة', 'Admin dashboard'), hint: tr('الموافقات والإعدادات والتقارير', 'Approvals, settings, reports'), show: hasRole('super_admin'), color: '#8B5CF6' },
  ].filter((a) => a.show);
  if (apps.length < 2) return null;
  const current = loc.pathname.startsWith('/merchant/register') ? 'customer'
    : loc.pathname.startsWith('/merchant') ? 'merchant' : loc.pathname.startsWith('/courier') ? 'courier' : loc.pathname.startsWith('/control') ? 'control' : loc.pathname.startsWith('/admin') ? 'admin' : 'customer';
  const cur = apps.find((a) => a.id === current) ?? apps[0];
  return (
    <>
      <button className={`app-switch ${light ? 'light' : ''}`} onClick={() => setOpen(true)} aria-label={tr('تبديل الواجهة', 'Switch app')} title={tr('تبديل الواجهة', 'Switch app')}>
        <LayoutGrid size={18} />{withLabel && <span>{cur.label}</span>}
      </button>
      {open && <Modal open onClose={() => setOpen(false)} title={tr('تنقّل بين الواجهات', 'Switch app')}>
        <div className="app-tiles">
          {apps.map((a) => (
            <button key={a.id} className={`app-tile ${a.id === current ? 'on' : ''}`} onClick={() => { setOpen(false); saveWorkspace(a.id); nav(a.to); }}>
              <span className="app-tile-ic" style={{ background: a.color }}>{a.icon}</span>
              <span style={{ flex: 1, textAlign: 'start' }}><b>{a.label}</b><small className="muted" style={{ display: 'block' }}>{a.hint}</small></span>
              {a.id === current && <Check size={20} color="var(--green)" />}
            </button>))}
        </div>
      </Modal>}
    </>
  );
}
