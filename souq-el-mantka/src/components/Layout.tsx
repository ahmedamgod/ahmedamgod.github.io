import { ReactNode, useEffect, useState } from 'react';
import { Link, NavLink, Navigate, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { Bell, Home, Search, ShoppingCart, ClipboardList, User, Menu, LogOut, Languages, Store, Headphones, ShieldCheck, BellRing, Sun, Moon, Sparkles } from 'lucide-react';
import { useTheme } from '../lib/theme';
import { useAuth } from '../lib/auth';
import { useLang } from '../lib/i18n';
import { useCart } from '../lib/cart';
import { useNotifications } from '../lib/notify';
import { alarmActive, stopAlarm, unlockAudio } from '../lib/sound';
import type { Role } from '../lib/types';
import { Spinner } from './ui';
import { AnimatedLogo } from './AnimatedLogo';
import { PullToRefresh } from './PullToRefresh';
import { AppSwitcher } from './AppSwitcher';
import { hasSeenWelcome } from '../pages/Welcome';


export function Logo({ sub = true }: { sub?: boolean }) {
  const { tr } = useLang();
  return (
    <span className="brand">
      <AnimatedLogo size={34} variant="mini" />
      <span>{tr('سوق المنطقة', 'Souq El Mantka')}{sub && <small>{tr('كل اللي محتاجه... حواليك', 'Everything you need, around you')}</small>}</span>
    </span>
  );
}

export function LangToggle({ light }: { light?: boolean }) {
  const { lang, setLang } = useLang();
  return (
    <button className="icon-btn" style={light ? { color: '#fff' } : undefined} onClick={() => setLang(lang === 'ar' ? 'en' : 'ar')}
      aria-label={lang === 'ar' ? 'English' : 'العربية'} title={lang === 'ar' ? 'English' : 'العربية'}>
      <Languages size={20} />
    </button>
  );
}

export function ThemeToggle({ light }: { light?: boolean }) {
  const t = useTheme();
  const { tr } = useLang();
  const dark = t.resolved === 'dark';
  return (
    <button className="icon-btn theme-btn" style={light ? { color: '#fff' } : undefined} onClick={() => t.set(dark ? 'light' : 'dark')}
      aria-label={dark ? tr('الوضع النهاري', 'Light mode') : tr('الوضع الليلي', 'Dark mode')} title={dark ? tr('الوضع النهاري', 'Light mode') : tr('الوضع الليلي', 'Dark mode')}>
      <span key={t.resolved} className="theme-ic">{dark ? <Sun size={20} /> : <Moon size={20} />}</span>
    </button>
  );
}

/** Sticky bar shown while the incoming-order alarm is ringing. */
export function AlarmBar() {
  const [on, setOn] = useState(false);
  const nav = useNavigate();
  const { tr } = useLang();
  const { hasRole } = useAuth();
  const loc = useLocation();
  const target = loc.pathname.startsWith('/courier') || (hasRole('courier') && !hasRole('merchant')) ? '/courier' : hasRole('merchant') ? '/merchant/orders' : '/notifications';
  useEffect(() => { const t = setInterval(() => setOn(alarmActive()), 400); return () => clearInterval(t); }, []);
  if (!on) return null;
  return (
    <div className="alarm-bar" role="alert">
      <BellRing /> {tr('طلب جديد / تنبيه عاجل!', 'New order / urgent alert!')}
      <button className="btn btn-dark btn-sm" onClick={() => { stopAlarm(); nav(target); }}>{tr('عرض الطلبات', 'View orders')}</button>
      <button className="btn btn-ghost btn-sm" onClick={stopAlarm}>{tr('إيقاف الصوت', 'Silence')}</button>
    </div>
  );
}

export function useUnlockAudioOnce() {
  useEffect(() => {
    const f = () => unlockAudio();
    window.addEventListener('pointerdown', f, { once: true });
    window.addEventListener('keydown', f, { once: true });
    return () => { window.removeEventListener('pointerdown', f); window.removeEventListener('keydown', f); };
  }, []);
}

export function CustomerLayout() {
  const { tr } = useLang();
  const { count } = useCart();
  const { unread } = useNotifications();
  const { session, ready } = useAuth();
  const loc = useLocation();
  if (ready && !session && loc.pathname === '/' && !hasSeenWelcome()) return <Navigate to="/welcome" replace />;
  return (
    <>
      <AlarmBar />
      <PullToRefresh />
      <header className="topbar">
        <div className="topbar-inner">
          <Link to="/"><Logo /></Link>
          <span className="spacer" />
          <AppSwitcher light />
          <Link to="/search" className="icon-btn" aria-label={tr('بحث', 'Search')} style={{ color: '#fff' }}><Search size={20} /></Link>
          <ThemeToggle light />
          <LangToggle light />
          <Link to={session ? '/notifications' : '/login'} className="icon-btn" aria-label={tr('الإشعارات', 'Notifications')} style={{ color: '#fff' }}>
            <Bell size={21} />{unread > 0 && <span className="dot">{unread > 9 ? '9+' : unread}</span>}
          </Link>
        </div>
      </header>
      <nav className="bottom-nav" aria-label={tr('القائمة الرئيسية', 'Main navigation')}>
        <NavLink to="/" end><Home size={22} />{tr('الرئيسية', 'Home')}</NavLink>
        <NavLink to="/feed"><Sparkles size={22} />{tr('اكتشف', 'Discover')}</NavLink>
        <NavLink to="/cart"><ShoppingCart size={22} />{tr('السلة', 'Cart')}{count > 0 && <span className="dot">{count}</span>}</NavLink>
        <NavLink to="/orders"><ClipboardList size={22} />{tr('طلباتي', 'Orders')}</NavLink>
        <NavLink to="/account"><User size={22} />{tr('حسابي', 'Account')}</NavLink>
      </nav>
      <Outlet />
    </>
  );
}

export interface NavItem { to: string; label: string; icon: ReactNode; count?: number; end?: boolean }
export function DashLayout({ title, nav, children, actions, section }: {
  title: string; nav: NavItem[]; children: ReactNode; actions?: ReactNode; section: string;
}) {
  const [open, setOpen] = useState(false);
  const { tr } = useLang();
  const { signOut, hasRole } = useAuth();
  const { unread } = useNotifications();
  const loc = useLocation();
  useEffect(() => setOpen(false), [loc.pathname]);
  return (
    <div className="dash">
      <AlarmBar />
      <PullToRefresh />
      {open && <div className="side-backdrop" onClick={() => setOpen(false)} />}
      <aside className={`dash-side ${open ? 'open' : ''}`} aria-label={section}>
        <Link to="/"><Logo sub={false} /></Link>
        <div className="side-label">{section}</div>
        {nav.map((n, i) => {
          // links that differ only by query string (?view=...) need manual active state
          const q = n.to.includes('?');
          const activeQ = q && (loc.pathname + loc.search).startsWith(n.to.split('&')[0]) || (q && i === 0 && !loc.search.includes('view='));
          return (
            <NavLink key={n.to} to={n.to} end={n.end} className={({ isActive }) => ((q ? activeQ : isActive) ? 'active' : '')}>
              {n.icon}<span>{n.label}</span>{!!n.count && <span className="side-count">{n.count}</span>}</NavLink>
          );
        })}
        <div className="side-label">{tr('تبديل الواجهة', 'Switch app')}</div>
        <NavLink to="/" end><Home size={18} /><span>{tr('تطبيق العملاء', 'Customer app')}</span></NavLink>
        {hasRole('merchant') && !loc.pathname.startsWith('/merchant') && <NavLink to="/merchant"><Store size={18} /><span>{tr('لوحة التاجر', 'Merchant')}</span></NavLink>}
        {(hasRole('support') || hasRole('super_admin')) && <NavLink to="/control"><Headphones size={18} /><span>{tr('مركز متابعة الطلبات', 'Order Control Center')}</span></NavLink>}
        {hasRole('super_admin') && <NavLink to="/admin" end><ShieldCheck size={18} /><span>{tr('لوحة الإدارة', 'Admin')}</span></NavLink>}
        <span className="spacer" />
        <button className="nav-btn" onClick={() => signOut()}><LogOut size={18} />{tr('تسجيل الخروج', 'Sign out')}</button>
      </aside>
      <main className="dash-main">
        <div className="dash-top">
          <button className="icon-btn dash-burger" onClick={() => setOpen(true)} aria-label="menu"><Menu /></button>
          <h1>{title}</h1>
          <span className="spacer" />
          <AppSwitcher withLabel />
          {actions}
          <ThemeToggle />
          <LangToggle />
          <Link to="/notifications" className="icon-btn" aria-label={tr('الإشعارات', 'Notifications')}>
            <Bell size={20} />{unread > 0 && <span className="dot">{unread > 9 ? '9+' : unread}</span>}
          </Link>
        </div>
        <div className="dash-content">{children}</div>
      </main>
    </div>
  );
}

export function RequireRole({ roles, children }: { roles?: Role[]; children: ReactNode }) {
  const { ready, session, roles: mine } = useAuth();
  const loc = useLocation();
  const { tr } = useLang();
  if (!ready) return <Spinner />;
  if (!session) return <Navigate to={`/login?next=${encodeURIComponent(loc.pathname)}`} replace />;
  if (roles && !roles.some((r) => mine.includes(r))) {
    return (
      <div className="page page-narrow"><div className="card">
        <h2>{tr('غير مصرح', 'Not authorized')}</h2>
        <p>{tr('حسابك معندوش صلاحية للصفحة دي.', 'Your account does not have access to this page.')}</p>
        <Link to="/" className="btn">{tr('الرئيسية', 'Home')}</Link>
      </div></div>
    );
  }
  return <>{children}</>;
}
