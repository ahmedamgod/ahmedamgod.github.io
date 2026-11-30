import { useState } from 'react';
import { Download, Share, X } from 'lucide-react';
import { useLang } from '../lib/i18n';
import { useInstall } from '../lib/install';

const KEY = 'souq.installDismissed';

/** Shown in the customer app until the app is installed or dismissed. */
export function InstallBanner({ force }: { force?: boolean }) {
  const { tr } = useLang();
  const inst = useInstall();
  const [hidden, setHidden] = useState(() => { try { return !force && localStorage.getItem(KEY) === '1'; } catch { return false; } });
  const [iosHelp, setIosHelp] = useState(false);
  if (inst.installed || hidden || (!inst.canPrompt && !inst.ios)) return null;
  const close = () => { setHidden(true); try { localStorage.setItem(KEY, '1'); } catch { /* ignore */ } };
  return (
    <div className="card install-card">
      <div className="row" style={{ flexWrap: 'nowrap' }}>
        <img src={`${import.meta.env.BASE_URL}icon-192.png`} alt="" width={48} height={48} style={{ borderRadius: 12 }} />
        <div style={{ flex: 1 }}>
          <b>{tr('ثبّت سوق المنطقة على موبايلك', 'Install Souq El Mantka')}</b>
          <div className="muted" style={{ fontSize: '.85rem' }}>{tr('يفتح زي أي تطبيق من الشاشة الرئيسية، أسرع ومن غير المتصفح', 'Opens like an app from your home screen')}</div>
        </div>
        {!force && <button className="icon-btn" onClick={close} aria-label={tr('إغلاق', 'Close')}><X size={18} /></button>}
      </div>
      {inst.canPrompt ? (
        <button className="btn btn-orange btn-block" style={{ marginTop: '.6rem' }} onClick={() => inst.install()}><Download size={18} /> {tr('تثبيت التطبيق', 'Install app')}</button>
      ) : (
        <>
          <button className="btn btn-soft btn-block" style={{ marginTop: '.6rem' }} onClick={() => setIosHelp(!iosHelp)}><Share size={17} /> {tr('إزاي أثبّته على الآيفون؟', 'How to install on iPhone?')}</button>
          {iosHelp && <ol style={{ margin: '.6rem 0 0', paddingInlineStart: '1.2rem' }}>
            <li>{tr('افتح الموقع من Safari', 'Open the site in Safari')}</li>
            <li>{tr('دوس زرار المشاركة (المربع والسهم لفوق)', 'Tap the Share button')}</li>
            <li>{tr('اختار "إضافة إلى الشاشة الرئيسية" ثم "إضافة"', 'Choose "Add to Home Screen" then "Add"')}</li>
          </ol>}
        </>
      )}
    </div>
  );
}
