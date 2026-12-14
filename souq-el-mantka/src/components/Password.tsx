import { useEffect, useState } from 'react';
import { Eye, EyeOff, KeyRound, MessageCircle, Phone } from 'lucide-react';
import { supabase, rpc } from '../lib/supabase';
import { useLang } from '../lib/i18n';
import { getSetting } from '../lib/data';
import { errorMessage, isValidEgMobile, localPhone, telHref, waHref } from '../lib/format';
import { Modal, useToast } from './ui';

export function PasswordInput({ value, onChange, autoComplete = 'new-password' }: { value: string; onChange: (v: string) => void; autoComplete?: string }) {
  const { tr } = useLang();
  const [show, setShow] = useState(false);
  return (
    <div style={{ position: 'relative' }}>
      <input className="input" dir="ltr" style={{ paddingRight: 52 }} type={show ? 'text' : 'password'} value={value} onChange={(e) => onChange(e.target.value)} autoComplete={autoComplete} />
      <button type="button" className="icon-btn" style={{ position: 'absolute', right: 4, top: 3 }} onClick={() => setShow(!show)} aria-label={show ? tr('إخفاء', 'Hide') : tr('إظهار', 'Show')}>{show ? <EyeOff size={18} /> : <Eye size={18} />}</button>
    </div>
  );
}

/** "Forgot password?" — no SMS / real e-mail, so the user asks support, who sets a new one from the admin panel. */
export function ForgotPassword({ open, onClose, phone }: { open: boolean; onClose: () => void; phone: string }) {
  const { tr } = useLang();
  const [p, setP] = useState<{ support_phone?: string; support_whatsapp?: string } | null>(null);
  const [num, setNum] = useState(phone);
  useEffect(() => { if (open) { setNum(phone); getSetting<{ support_phone?: string; support_whatsapp?: string }>('platform').then(setP); } }, [open, phone]);
  const ok = isValidEgMobile(num);
  const msg = tr(`السلام عليكم، نسيت كلمة السر بتاعة حسابي في سوق المنطقة. رقمي: ${num}`, `Hi, I forgot my Souq El Mantka password. My number: ${num}`);
  return (
    <Modal open={open} onClose={onClose} title={tr('نسيت كلمة السر؟', 'Forgot password?')}>
      <p className="muted">{tr('ابعت لخدمة العملاء من نفس الرقم المسجل بيه، وهيبعتولك كلمة سر جديدة تدخل بيها، وبعدها تقدر تغيرها من "حسابي".',
        'Message support from your registered number; they will send you a new password you can change later in "My account".')}</p>
      <label className="field"><span>{tr('رقم الموبايل المسجل', 'Registered mobile')}</span>
        <input className="input" dir="ltr" inputMode="tel" placeholder="01xxxxxxxxx" value={num} onChange={(e) => setNum(e.target.value)} /></label>
      {p?.support_whatsapp && <a className={`btn btn-block ${ok ? '' : 'disabled'}`} style={{ background: '#25D366', pointerEvents: ok ? undefined : 'none', opacity: ok ? 1 : .5 }} href={waHref(p.support_whatsapp, msg)} target="_blank" rel="noopener"><MessageCircle size={18} /> {tr('ابعت على واتساب', 'Send on WhatsApp')}</a>}
      {p?.support_phone && <a className="btn btn-soft btn-block" style={{ marginTop: '.5rem' }} href={telHref(p.support_phone)}><Phone size={18} /> {tr('اتصل بخدمة العملاء', 'Call support')} <span className="ltr">{localPhone(p.support_phone)}</span></a>}
      {p && !p.support_whatsapp && !p.support_phone && <div className="alert alert-warn">{tr('تواصل مع إدارة سوق المنطقة علشان يغيرولك كلمة السر.', 'Contact Souq El Mantka admin to reset your password.')}</div>}
    </Modal>
  );
}

/** Logged-in user changes their own password. */
export function ChangePassword() {
  const { tr } = useLang();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [pw, setPw] = useState('');
  const [pw2, setPw2] = useState('');
  const [busy, setBusy] = useState(false);
  const save = async () => {
    setBusy(true);
    try {
      const { error } = await supabase.auth.updateUser({ password: pw });
      if (error) throw error;
      toast(tr('اتغيرت كلمة السر', 'Password changed')); setOpen(false); setPw(''); setPw2('');
    } catch (e) { toast(errorMessage(e, tr), 'danger'); } finally { setBusy(false); }
  };
  return (<>
    <button className="btn btn-soft btn-block" onClick={() => setOpen(true)}><KeyRound size={18} /> {tr('تغيير كلمة السر', 'Change password')}</button>
    <Modal open={open} onClose={() => setOpen(false)} title={tr('تغيير كلمة السر', 'Change password')}>
      <label className="field"><span>{tr('كلمة السر الجديدة', 'New password')}</span><PasswordInput value={pw} onChange={setPw} /></label>
      <label className="field"><span>{tr('اكتبها تاني', 'Repeat it')}</span><PasswordInput value={pw2} onChange={setPw2} /></label>
      <small style={{ color: pw.length >= 8 ? 'var(--green)' : 'var(--muted)' }}>{pw.length >= 8 ? '✓ ' + tr('مناسبة', 'OK') : tr(`8 حروف/أرقام على الأقل (${pw.length}/8)`, `At least 8 characters (${pw.length}/8)`)}</small>
      {pw2 && pw !== pw2 && <div className="alert alert-danger">{tr('الكلمتين مش زي بعض', "Passwords don't match")}</div>}
      <button className="btn btn-block" style={{ marginTop: '.6rem' }} disabled={busy || pw.length < 8 || pw !== pw2} onClick={save}>{tr('حفظ', 'Save')}</button>
    </Modal>
  </>);
}

/** Google Play requires in-app account deletion. */
export function DeleteAccount({ onDeleted }: { onDeleted: () => void }) {
  const { tr } = useLang();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [word, setWord] = useState('');
  const [busy, setBusy] = useState(false);
  const confirmWord = tr('حذف', 'DELETE');
  const go = async () => {
    setBusy(true);
    try { await rpc('delete_my_account'); toast(tr('اتمسح حسابك. نتمنى نشوفك تاني 👋', 'Your account was deleted')); setOpen(false); onDeleted(); }
    catch (e) { toast(errorMessage(e, tr), 'danger'); } finally { setBusy(false); }
  };
  return (<>
    <button className="btn btn-ghost btn-block" style={{ color: 'var(--red)', fontSize: '.85rem' }} onClick={() => { setOpen(true); setWord(''); }}>{tr('حذف حسابي نهائياً', 'Delete my account')}</button>
    <Modal open={open} onClose={() => setOpen(false)} title={tr('حذف الحساب', 'Delete account')}>
      <p>{tr('هيتمسح اسمك ورقمك وعنوانك ومفضلتك وإشعاراتك وتعليقاتك، ومش هتقدر تدخل بالحساب ده تاني. الطلبات القديمة بتفضل عند المحلات من غير بياناتك الشخصية (علشان حساباتهم).',
        'Your name, phone, address, favourites, notifications and comments are removed and you can no longer sign in. Past orders stay with the shops without your personal data.')}</p>
      <p className="muted" style={{ fontSize: '.85rem' }}>{tr('التجار والطيارين والموظفين: كلموا الإدارة علشان نقفل المحل أو الحساب الأول.', 'Merchants, couriers and staff: contact the admin first.')}</p>
      <label className="field"><span>{tr(`اكتب "${confirmWord}" للتأكيد`, `Type "${confirmWord}" to confirm`)}</span><input className="input" value={word} onChange={(e) => setWord(e.target.value)} /></label>
      <button className="btn btn-danger btn-block" disabled={busy || word.trim() !== confirmWord} onClick={go}>{tr('احذف حسابي', 'Delete my account')}</button>
    </Modal>
  </>);
}
