import { useEffect, useState } from 'react';
import { BellRing } from 'lucide-react';
import { useLang } from '../lib/i18n';
import { useToast } from './ui';
import { disablePush, enablePush, isIOS, pushState, sendTestPush, type PushState } from '../lib/push';

/** "turn on order alerts on this phone" — shown on the shop and courier dashboards */
export function PushCard({ who = 'merchant' }: { who?: 'merchant' | 'courier' }) {
  const { tr } = useLang();
  const toast = useToast();
  const [st, setSt] = useState<PushState | null>(null);
  const [busy, setBusy] = useState(false);
  const [help, setHelp] = useState(false);
  useEffect(() => { pushState().then(setSt, () => setSt('unsupported')); }, []);
  if (!st || st === 'unsupported' || st === 'not-ready') return null;

  const turnOn = async () => {
    setBusy(true);
    try {
      const r = await enablePush(); setSt(r);
      if (r === 'on') { toast(tr('تمام! التنبيهات اشتغلت على الموبايل ده', 'Alerts are on for this phone'), 'info'); await sendTestPush().catch(() => {}); }
      else if (r === 'denied') toast(tr('الإشعارات مقفولة من المتصفح', 'Notifications are blocked in the browser'), 'danger');
    } catch (e) { toast(tr('معرفناش نشغّل التنبيهات: ', 'Could not turn alerts on: ') + (e as Error).message, 'danger'); }
    finally { setBusy(false); }
  };
  const test = async () => {
    setBusy(true);
    try { await sendTestPush(); toast(tr('بعتنا تنبيه تجربة — اقفل التطبيق واستنى ثواني', 'Test sent — close the app and wait a few seconds'), 'info'); }
    catch (e) { toast((e as Error).message, 'danger'); } finally { setBusy(false); }
  };
  const off = async () => { setBusy(true); await disablePush(); setSt('off'); setBusy(false); };
  const what = who === 'courier' ? tr('الأوردرات اللي بتتسند لك', 'orders assigned to you') : tr('الأوردرات الجديدة', 'new orders');

  if (st === 'on') return (
    <div className="push-card on">
      <span>✅ {tr(`تنبيهات ${what} شغالة على الموبايل ده حتى والتطبيق مقفول`, `Alerts for ${what} are on for this phone, even when the app is closed`)}</span>
      <span className="row" style={{ gap: '.4rem' }}>
        <button className="btn btn-soft btn-sm" disabled={busy} onClick={test}>{tr('جرّب', 'Test')}</button>
        <button className="btn btn-ghost btn-sm" disabled={busy} onClick={() => setHelp(!help)}>{tr('صوت أعلى؟', 'Louder?')}</button>
        <button className="btn btn-ghost btn-sm" disabled={busy} onClick={off}>{tr('إيقاف', 'Turn off')}</button>
      </span>
      {help && <LoudTips />}
    </div>);

  return (
    <div className="push-card">
      <div className="row" style={{ gap: '.6rem', alignItems: 'flex-start' }}>
        <BellRing size={28} className="push-ic" />
        <div style={{ flex: 1 }}>
          <b>{tr(`فعّل تنبيهات ${what}`, `Turn on alerts for ${what}`)}</b>
          <small style={{ display: 'block' }}>{tr('الموبايل هيرن ويهتز أول ما ييجي أوردر — حتى لو التطبيق مقفول والشاشة مطفية.', 'Your phone rings and vibrates for every order — even with the app closed and the screen off.')}</small>
        </div>
      </div>
      {st === 'need-install' && <div className="alert alert-info" style={{ margin: '.6rem 0 0' }}>
        {tr('على الآيفون: دوس زرار المشاركة ⬆️ ثم "إضافة إلى الشاشة الرئيسية"، وافتح التطبيق من الأيقونة وبعدين فعّل التنبيهات.', 'On iPhone: tap Share ⬆️ → "Add to Home Screen", open the app from the icon, then turn alerts on.')}</div>}
      {st === 'denied' && <div className="alert alert-warn" style={{ margin: '.6rem 0 0' }}>
        {isIOS() ? tr('الإشعارات مقفولة: الإعدادات ← الإشعارات ← سوق المنطقة ← سماح.', 'Blocked: Settings → Notifications → Souq El Mantka → Allow.')
          : tr('الإشعارات مقفولة: دوس على القفل 🔒 جنب عنوان الموقع ← الأذونات ← الإشعارات ← سماح، وبعدين ارجع دوس "فعّل".', 'Blocked: tap the 🔒 next to the address → Permissions → Notifications → Allow, then tap "Turn on" again.')}</div>}
      {st !== 'need-install' && <button className="btn btn-lg" style={{ width: '100%', marginTop: '.7rem' }} disabled={busy} onClick={turnOn}>🔔 {tr('فعّل التنبيهات', 'Turn on alerts')}</button>}
    </div>);
}

function LoudTips() {
  const { tr } = useLang();
  return (
    <ol className="push-tips">
      <li>{tr('إعدادات الموبايل ← التطبيقات ← Chrome (أو سوق المنطقة) ← الإشعارات.', 'Phone settings → Apps → Chrome (or Souq El Mantka) → Notifications.')}</li>
      <li>{tr('افتح "ahmedamgod.github.io" وخلي الأهمية "عاجل / عالي" وشغّل "الصوت" و"الظهور على الشاشة".', 'Open "ahmedamgod.github.io": set importance to Urgent / High, enable Sound and Pop on screen.')}</li>
      <li>{tr('اختار نغمة عالية من "الصوت"، وخلي صوت الإشعارات في الموبايل عالي ومش صامت.', 'Pick a loud tone under Sound and keep notification volume up (not silent).')}</li>
      <li>{tr('لو الموبايل فيه "توفير البطارية" للتطبيق ده خليه "بدون قيود".', 'If battery saver restricts this app, set it to "Unrestricted".')}</li>
    </ol>);
}
