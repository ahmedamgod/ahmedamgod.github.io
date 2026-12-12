import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Heart, Bell, LifeBuoy, Store, Headphones, ShieldCheck, LogOut, MapPin, Languages, ChevronLeft } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { useLang } from '../../lib/i18n';
import { useAuth } from '../../lib/auth';
import { localPhone } from '../../lib/format';
import { askBrowserNotifications } from '../../lib/sound';
import { readLocalLoc } from '../../lib/data';
import { Badge, useAction } from '../../components/ui';
import { LocationModal } from '../../components/LocationModal';
import { InstallBanner } from '../../components/InstallBanner';
import { applyUpdate, checkForUpdate, useUpdate } from '../../lib/update';
import { useTheme, ThemePref } from '../../lib/theme';
import { ChangePassword, DeleteAccount } from '../../components/Password';

export default function Account() {
  const { tr, lang, setLang } = useLang();
  const { profile, roles, hasRole, signOut, refresh, session } = useAuth();
  const [name, setName] = useState('');
  const [locOpen, setLocOpen] = useState(false);
  const { busy, run } = useAction();
  const upd = useUpdate();
  const theme = useTheme();
  const [checking, setChecking] = useState(false);
  useEffect(() => setName(profile?.full_name ?? ''), [profile]);

  const Item = ({ to, icon, label, extra }: { to: string; icon: React.ReactNode; label: string; extra?: React.ReactNode }) => (
    <Link to={to} className="row-between" style={{ padding: '.8rem .2rem', borderBottom: '1px solid var(--line)', color: 'inherit' }}>
      <span className="row">{icon}<b>{label}</b>{extra}</span><ChevronLeft size={18} style={{ transform: lang === 'en' ? 'scaleX(-1)' : undefined }} />
    </Link>
  );

  return (
    <div className="page page-narrow">
      <h1>{tr('حسابي', 'My account')}</h1>
      <InstallBanner force />
      <div className="card">
        <div className="row-between">
          <div><b>{profile?.full_name || tr('بدون اسم', 'No name')}</b><br /><small className="muted ltr">{localPhone(profile?.phone)}</small></div>
          <div className="row" style={{ gap: '.3rem' }}>{roles.map((r) => <Badge key={r} tone={r === 'customer' ? 'muted' : 'brand'}>{
            { customer: tr('عميل', 'Customer'), merchant: tr('تاجر', 'Merchant'), support: tr('متابعة', 'Support'), super_admin: tr('مدير', 'Admin'), courier: tr('طيار', 'Courier') }[r]}</Badge>)}</div>
        </div>
        <div className="divider" />
        <label className="field"><span>{tr('الاسم بالكامل', 'Full name')}</span>
          <input className="input" value={name} onChange={(e) => setName(e.target.value)} /></label>
        <button className="btn btn-sm" disabled={busy === 'name' || name.trim().length < 2 || name === profile?.full_name}
          onClick={() => run('name', async () => { const r = await supabase.from('profiles').update({ full_name: name.trim() }).eq('id', session!.user.id); if (r.error) throw r.error; await refresh(); }, tr('تم الحفظ', 'Saved'))}>
          {tr('حفظ', 'Save')}</button>
      </div>

      {(hasRole('merchant') || hasRole('support') || hasRole('super_admin')) && (
        <div className="card">
          <h3>{tr('واجهات العمل', 'Work apps')}</h3>
          {hasRole('merchant') && <Item to="/merchant" icon={<Store size={19} />} label={tr('لوحة التاجر', 'Merchant dashboard')} />}
          {(hasRole('support') || hasRole('super_admin')) && <Item to="/control" icon={<Headphones size={19} />} label={tr('مركز متابعة الطلبات', 'Order Control Center')} />}
          {hasRole('super_admin') && <Item to="/admin" icon={<ShieldCheck size={19} />} label={tr('لوحة الإدارة', 'Admin dashboard')} />}
        </div>
      )}

      <div className="card">
        <button className="row-between btn-ghost" style={{ width: '100%', padding: '.8rem .2rem', border: 'none', borderBottom: '1px solid var(--line)', background: 'none', cursor: 'pointer', font: 'inherit' }} onClick={() => setLocOpen(true)}>
          <span className="row"><MapPin size={19} /><b>{tr('منطقتي وعنوان التوصيل', 'My area & address')}</b></span></button>
        <Item to="/favorites" icon={<Heart size={19} />} label={tr('المحلات المفضلة', 'Favorite shops')} />
        <Item to="/notifications" icon={<Bell size={19} />} label={tr('الإشعارات', 'Notifications')} />
        <Item to="/support" icon={<LifeBuoy size={19} />} label={tr('الدعم والشكاوى', 'Support & complaints')} />
        {!hasRole('merchant') && <Item to="/merchant/register" icon={<Store size={19} />} label={tr('سجّل محلك على المنصة', 'Register your shop')} />}
        <div className="row-between" style={{ padding: '.8rem .2rem' }}>
          <span className="row"><Languages size={19} /><b>{tr('اللغة', 'Language')}</b></span>
          <div className="seg"><button className={lang === 'ar' ? 'active' : ''} onClick={() => setLang('ar')}>العربية</button><button className={lang === 'en' ? 'active' : ''} onClick={() => setLang('en')}>English</button></div>
        </div>
        <div className="row-between" style={{ padding: '.8rem .2rem', borderTop: '1px solid var(--line)' }}>
          <b>{tr('المظهر', 'Appearance')}</b>
          <div className="seg">{([['auto', tr('تلقائي', 'Auto')], ['light', tr('☀️ نهاري', '☀️ Light')], ['dark', tr('🌙 ليلي', '🌙 Dark')]] as [ThemePref, string][]).map(([k, l]) =>
            <button key={k} className={theme.pref === k ? 'active' : ''} onClick={() => theme.set(k)}>{l}</button>)}</div>
        </div>
        <small className="muted" style={{ display: 'block', marginBottom: '.6rem' }}>{tr('"تلقائي" بيمشي مع الوضع الليلي/النهاري بتاع موبايلك.', '"Auto" follows your phone\'s light/dark setting.')}</small>
        <button className="btn btn-soft btn-sm" onClick={async () => {
          const p = await askBrowserNotifications();
          alert(p === 'granted' ? tr('تم تفعيل إشعارات المتصفح', 'Browser notifications enabled') : tr('الإشعارات غير مفعلة من المتصفح', 'Browser notifications not allowed'));
        }}>{tr('تفعيل إشعارات المتصفح', 'Enable browser notifications')}</button>
      </div>
      <div className="card">
        <div className="row-between">
          <div><b>{tr('إصدار التطبيق', 'App version')}</b> <span className="ltr">{upd.current}</span>
            <br /><small className="muted">{upd.available ? tr(`فيه تحديث جديد: ${upd.remote?.version}`, `Update available: ${upd.remote?.version}`) : tr('عندك أحدث نسخة', 'You have the latest version')}</small></div>
          {upd.available
            ? <button className="btn btn-orange btn-sm" onClick={applyUpdate}>{tr('تحديث الآن', 'Update now')}</button>
            : <button className="btn btn-soft btn-sm" disabled={checking} onClick={async () => { setChecking(true); await checkForUpdate(); setChecking(false); }}>{checking ? '...' : tr('التحقق من التحديثات', 'Check for updates')}</button>}
        </div>
      </div>
      {session && <div style={{ marginTop: '1rem' }}><ChangePassword /></div>}
      <button className="btn btn-ghost btn-block" style={{ marginTop: '1rem', color: 'var(--red)' }} onClick={() => signOut()}><LogOut size={18} /> {tr('تسجيل الخروج', 'Sign out')}</button>
      {session && <div style={{ marginTop: '.6rem' }}><DeleteAccount onDeleted={() => signOut()} /></div>}
      <DevCard dark={theme.resolved === 'dark'} version={upd.current} />
      <p style={{ textAlign: 'center', fontSize: '.8rem', marginTop: '.6rem' }}><a href={`${import.meta.env.BASE_URL}privacy.html`} target="_blank" rel="noopener">{tr('سياسة الخصوصية', 'Privacy policy')}</a></p>
      {locOpen && <LocationModal open onClose={() => setLocOpen(false)} value={profile ? { city_id: profile.city_id, neighborhood_id: profile.neighborhood_id, lat: profile.lat, lng: profile.lng, address: profile.address_text } : readLocalLoc()} onSaved={() => {}} />}
    </div>
  );
}

/** «عن المطوّر»: who made the app + WhatsApp / call / suggest / report. One shared card for every app: /shared/web/about.js (loaded in index.html). */
function DevCard({ dark, version }: { dark: boolean; version: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const A = (window as unknown as { AhmedAbout?: { card: (app: string, o: object) => HTMLElement } }).AhmedAbout;
    const box = ref.current;
    if (!A || !box) return;
    box.replaceChildren(A.card('سوق المنطقة', { dark, version }));
  }, [dark, version]);
  return <div ref={ref} />;
}
