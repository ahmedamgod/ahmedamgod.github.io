import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Crosshair, LogIn, UserPlus, ShoppingBag, Store } from 'lucide-react';
import { useLang } from '../lib/i18n';
import { readLocalLoc, saveLocalLoc, useCities, useNeighborhoods } from '../lib/data';
import { AnimatedLogo } from '../components/AnimatedLogo';

const KEY = 'souq.welcomed.v1';
export const hasSeenWelcome = () => { try { return localStorage.getItem(KEY) === '1'; } catch { return true; } };
const markSeen = () => { try { localStorage.setItem(KEY, '1'); } catch { /* ignore */ } };

/** First-launch screen: language, area, then sign in / register / browse as guest. */
export default function Welcome() {
  const { tr, lang, setLang, pick } = useLang();
  const nav = useNavigate();
  const cities = useCities() ?? [];
  const hoods = useNeighborhoods() ?? [];
  const start = readLocalLoc();
  const [cityId, setCityId] = useState<number | null>(start.city_id);
  const [hoodId, setHoodId] = useState<number | null>(start.neighborhood_id);
  const [coords, setCoords] = useState<{ lat: number | null; lng: number | null }>({ lat: start.lat, lng: start.lng });
  const [locating, setLocating] = useState(false);
  const city = cityId ?? cities[0]?.id ?? null;

  function locate() {
    if (!navigator.geolocation) return;
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (p) => { setCoords({ lat: p.coords.latitude, lng: p.coords.longitude }); setLocating(false); },
      () => { setLocating(false); alert(tr('مقدرناش نحدد موقعك. فعّل الـ GPS واسمح للتطبيق.', 'Could not get your location.')); },
      { enableHighAccuracy: true, timeout: 12000 });
  }
  function go(to: string) {
    const h = hoods.find((x) => x.id === hoodId);
    saveLocalLoc({ city_id: city, neighborhood_id: hoodId, lat: coords.lat ?? h?.lat ?? null, lng: coords.lng ?? h?.lng ?? null });
    markSeen();
    nav(to, { replace: true });
  }

  return (
    <div className="welcome">
      <div className="welcome-inner">
        <AnimatedLogo size={132} />
        <h1>{tr('سوق المنطقة', 'Souq El Mantka')}</h1>
        <p className="tagline">{tr('كل اللي محتاجه... حواليك', 'Everything you need, around you')}</p>
        <p className="sub">{tr('اطلب من محلات منطقتك مباشرة — سوبر ماركت، صيدليات، مطاعم وخدمات.', 'Order straight from your neighborhood shops.')}</p>

        <div className="welcome-card">
          <div className="seg" role="group" aria-label="Language">
            <button className={lang === 'ar' ? 'active' : ''} onClick={() => setLang('ar')}>العربية</button>
            <button className={lang === 'en' ? 'active' : ''} onClick={() => setLang('en')}>English</button>
          </div>
          <span className="label">{tr('منطقتك', 'Your area')}</span>
          <div className="grid-2">
            <select className="input" value={city ?? ''} onChange={(e) => { setCityId(Number(e.target.value)); setHoodId(null); }} aria-label={tr('المدينة', 'City')}>
              {cities.map((c) => <option key={c.id} value={c.id}>{pick(c)}</option>)}
            </select>
            <select className="input" value={hoodId ?? ''} onChange={(e) => setHoodId(e.target.value ? Number(e.target.value) : null)} aria-label={tr('الحي', 'Neighborhood')}>
              <option value="">{tr('كل المناطق', 'All areas')}</option>
              {hoods.filter((h) => h.city_id === city).map((h) => <option key={h.id} value={h.id}>{pick(h)}</option>)}
            </select>
          </div>
          <button className="btn btn-soft btn-sm" onClick={locate} disabled={locating}>
            <Crosshair size={16} /> {coords.lat ? tr('✓ تم تحديد موقعك', '✓ Location set') : locating ? '...' : tr('استخدم موقعي لأقرب المحلات', 'Use my location for nearest shops')}
          </button>
        </div>

        <div className="welcome-actions">
          <button className="btn btn-orange btn-lg btn-block" onClick={() => go('/login?mode=register')}><UserPlus size={19} /> {tr('حساب جديد', 'Create account')}</button>
          <button className="btn btn-lg btn-block" onClick={() => go('/login')}><LogIn size={19} /> {tr('تسجيل الدخول', 'Sign in')}</button>
          <button className="btn btn-ghost btn-block" onClick={() => go('/')}><ShoppingBag size={18} /> {tr('تصفح كضيف', 'Browse as guest')}</button>
        </div>
        <a className="merchant-link" href="#" onClick={(e) => { e.preventDefault(); go('/login?mode=register&next=/merchant/register'); }}>
          <Store size={16} style={{ verticalAlign: 'middle' }} /> {tr('عندك محل؟ سجّل محلك واستقبل طلبات', 'Own a shop? Register it')}
        </a>
      </div>
    </div>
  );
}
