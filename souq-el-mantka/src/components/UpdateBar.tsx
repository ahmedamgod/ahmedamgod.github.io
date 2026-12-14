import { useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { useLang } from '../lib/i18n';
import { applyUpdate, useUpdate } from '../lib/update';

/** Shown on every screen as soon as a new version is published. */
export function UpdateBar() {
  const { tr } = useLang();
  const u = useUpdate();
  if (u.required) return <UpdateGate />;
  if (!u.available) return null;
  return (
    <div className="update-bar" role="status">
      <RefreshCw size={18} />
      <span>{tr(`تحديث جديد متاح${u.remote?.version ? ` (${u.remote.version})` : ''}`, `New update available${u.remote?.version ? ` (${u.remote.version})` : ''}`)}</span>
      <button className="btn btn-orange btn-sm" onClick={applyUpdate}>{tr('تحديث الآن', 'Update now')}</button>
    </div>
  );
}

/** An older version than the published one: the app politely asks to update before continuing. */
function UpdateGate() {
  const { tr } = useLang();
  const u = useUpdate();
  const [busy, setBusy] = useState(false);
  return (
    <div className="update-gate" role="dialog" aria-modal="true" aria-labelledby="ug-title">
      <div className="update-gate-card">
        <div className="update-gate-ic">🎉</div>
        <h2 id="ug-title">{tr('في نسخة جديدة من سوق المنطقة!', 'A new version of Souq El Mantka is here!')}</h2>
        <p>{tr('عملنا تحسينات وإصلاحات جديدة علشان تجربتك تبقى أحسن. محتاجين منك تحدّث التطبيق الأول — العملية بتاخد ثواني بس.',
          'We made improvements and fixes for a better experience. Please update the app first — it only takes a few seconds.')}</p>
        <p className="muted" style={{ fontSize: '.85rem' }}>{tr('متقلقش، حسابك وسلتك وطلباتك كلها محفوظة.', "Don't worry, your account, cart and orders are all kept.")}</p>
        <button className="btn btn-lg" style={{ width: '100%' }} disabled={busy} onClick={() => { setBusy(true); applyUpdate(); }}>
          <RefreshCw size={18} className={busy ? 'spin' : undefined} /> {busy ? tr('بنحدّث...', 'Updating...') : tr('حدّث دلوقتي', 'Update now')}
        </button>
        <small className="muted ltr" style={{ display: 'block', marginTop: '.7rem' }}>{u.current} → {u.remote?.version}</small>
        <p className="muted" style={{ fontSize: '.78rem', marginTop: '.5rem' }}>{tr('لو فضلت الرسالة دي ظاهرة، اقفل التطبيق خالص وافتحه تاني.', 'If this keeps showing, fully close the app and open it again.')}</p>
      </div>
    </div>
  );
}
