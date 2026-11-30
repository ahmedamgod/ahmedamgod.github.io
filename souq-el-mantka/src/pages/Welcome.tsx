import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { LogIn, UserPlus, ShoppingBag, Store } from 'lucide-react';
import { useLang } from '../lib/i18n';
import { readLocalLoc, saveLocalLoc } from '../lib/data';
import { LocationPicker, PlaceValue } from '../components/LocationPicker';
import { AnimatedLogo } from '../components/AnimatedLogo';

const KEY = 'souq.welcomed.v1';
export const hasSeenWelcome = () => { try { return localStorage.getItem(KEY) === '1'; } catch { return true; } };
const markSeen = () => { try { localStorage.setItem(KEY, '1'); } catch { /* ignore */ } };

/** First-launch screen: language, area, then sign in / register / browse as guest. */
export default function Welcome() {
  const { tr, lang, setLang } = useLang();
  const nav = useNavigate();
  const [place, setPlace] = useState<PlaceValue>(readLocalLoc());

  function go(to: string) {
    saveLocalLoc(place);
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
          <span className="label">{tr('موقعك', 'Your location')}</span>
          <LocationPicker value={place} onChange={setPlace} dark />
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
