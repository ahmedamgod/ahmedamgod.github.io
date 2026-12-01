import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Eye, EyeOff } from 'lucide-react';
import { useAuth } from '../../lib/auth';
import { useLang } from '../../lib/i18n';
import { AUTH_MODE } from '../../lib/supabase';
import { errorMessage, isValidEgMobile } from '../../lib/format';
import { ErrorBox } from '../../components/ui';
import { LangToggle } from '../../components/Layout';
import { AnimatedLogo } from '../../components/AnimatedLogo';
import { ForgotPassword } from '../../components/Password';


export default function Login() {
  const { tr } = useLang();
  const auth = useAuth();
  const nav = useNavigate();
  const [params] = useSearchParams();
  const next = params.get('next') || '/';
  const [mode, setMode] = useState<'login' | 'register'>(params.get('mode') === 'register' ? 'register' : 'login');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [show, setShow] = useState(false);
  const [code, setCode] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [forgot, setForgot] = useState(false);

  useEffect(() => { if (auth.session) nav(next, { replace: true }); }, [auth.session, nav, next]);

  async function submit(e: React.FormEvent) {
    e.preventDefault(); setError(null); setInfo(null);
    if (!isValidEgMobile(phone)) { setError(tr('اكتب رقم موبايل مصري صحيح (01xxxxxxxxx)', 'Enter a valid Egyptian mobile (01xxxxxxxxx)')); return; }
    if (mode === 'register' && name.trim().length < 2) { setError(tr('اكتب اسمك', 'Enter your name')); return; }
    setBusy(true);
    try {
      if (AUTH_MODE === 'otp') {
        if (!otpSent) { await auth.sendOtp(phone, mode === 'register' ? name : undefined); setOtpSent(true); setInfo(tr('بعتنالك كود في رسالة SMS', 'We sent you an SMS code')); }
        else { await auth.verifyOtp(phone, code); }
      } else if (mode === 'register') {
        if (password.length < 8) throw new Error(tr('كلمة السر لازم 8 حروف/أرقام على الأقل', 'Password must be at least 8 characters'));
        const r = await auth.signUpPassword(name, phone, password);
        if (r.needsConfirmation) setInfo(tr('الحساب اتعمل لكن محتاج تفعيل. (المدير: عطّل "Confirm email" في إعدادات Supabase Auth)', 'Account created but needs confirmation. (Admin: disable "Confirm email" in Supabase Auth)'));
      } else {
        await auth.signInPassword(phone, password);
      }
    } catch (err) { setError(errorMessage(err, tr)); }
    finally { setBusy(false); }
  }

  return (
    <div className="auth-wrap">
      <div className="auth-card">
        <div style={{ display: 'flex', justifyContent: 'flex-end' }}><LangToggle /></div>
        <div className="auth-logo">
          <AnimatedLogo size={84} />
          <h1>{tr('سوق المنطقة', 'Souq El Mantka')}</h1>
          <small className="muted">{tr('كل اللي محتاجه... حواليك', 'Everything you need, around you')}</small>
        </div>
        <div className="seg" style={{ marginBottom: '1rem' }}>
          <button className={mode === 'login' ? 'active' : ''} onClick={() => { setMode('login'); setOtpSent(false); }}>{tr('تسجيل دخول', 'Sign in')}</button>
          <button className={mode === 'register' ? 'active' : ''} onClick={() => { setMode('register'); setOtpSent(false); }}>{tr('حساب جديد', 'Register')}</button>
        </div>
        <form onSubmit={submit}>
          {mode === 'register' && <label className="field"><span>{tr('الاسم بالكامل', 'Full name')}</span>
            <input className="input" value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" disabled={otpSent} /></label>}
          <label className="field"><span>{tr('رقم الموبايل', 'Mobile number')}</span>
            <input className="input" dir="ltr" inputMode="tel" placeholder="01xxxxxxxxx" value={phone} onChange={(e) => setPhone(e.target.value)} autoComplete="tel" disabled={otpSent} /></label>
          {AUTH_MODE === 'password' && <label className="field"><span>{tr('كلمة السر', 'Password')}</span>
            <div style={{ position: 'relative' }}>
              <input className="input" dir="ltr" style={{ paddingRight: 52 }} type={show ? 'text' : 'password'} value={password} onChange={(e) => setPassword(e.target.value)}
                autoComplete={mode === 'login' ? 'current-password' : 'new-password'} minLength={mode === 'register' ? 8 : undefined} />
              <button type="button" className="icon-btn" style={{ position: 'absolute', right: 4, top: 3 }} onClick={() => setShow(!show)} aria-label={show ? tr('إخفاء كلمة السر', 'Hide password') : tr('إظهار كلمة السر', 'Show password')}>{show ? <EyeOff size={18} /> : <Eye size={18} />}</button>
            </div>
            {mode === 'login' && <button type="button" className="link-btn" onClick={() => setForgot(true)}>{tr('نسيت كلمة السر؟', 'Forgot password?')}</button>}
            {mode === 'register' && <small style={{ color: password.length >= 8 ? 'var(--green)' : 'var(--muted)' }}>
              {password.length >= 8 ? tr('✓ كلمة السر مناسبة', '✓ Password OK') : tr(`8 حروف/أرقام على الأقل (${password.length}/8)`, `At least 8 characters (${password.length}/8)`)}</small>}
            </label>}
          {AUTH_MODE === 'otp' && otpSent && <label className="field"><span>{tr('كود التحقق', 'Verification code')}</span>
            <input className="input" dir="ltr" inputMode="numeric" maxLength={6} value={code} onChange={(e) => setCode(e.target.value)} autoComplete="one-time-code" /></label>}
          <ErrorBox error={error} />
          {info && <div className="alert alert-info">{info}</div>}
          <button className="btn btn-lg btn-block" disabled={busy}>
            {busy ? '...' : AUTH_MODE === 'otp' ? (otpSent ? tr('تأكيد الكود', 'Verify code') : tr('ابعت كود التحقق', 'Send code'))
              : mode === 'login' ? tr('دخول', 'Sign in') : tr('إنشاء الحساب', 'Create account')}
          </button>
          {AUTH_MODE === 'otp' && otpSent && <button type="button" className="btn btn-ghost btn-block" style={{ marginTop: '.5rem' }} onClick={() => { setOtpSent(false); setCode(''); }}>{tr('تغيير الرقم / إعادة الإرسال', 'Change number / resend')}</button>}
        </form>
        <p style={{ textAlign: 'center', marginTop: '1rem' }}><Link to="/">{tr('تصفح بدون تسجيل', 'Browse without signing in')}</Link></p>
        <p className="muted" style={{ fontSize: '.78rem', textAlign: 'center' }}>{tr('بياناتك محمية ومش بتتشارك غير مع المحل اللي بتطلب منه لتوصيل طلبك.', 'Your data is only shared with the shop you order from, to fulfill your order.')}</p>
      </div>
      <ForgotPassword open={forgot} onClose={() => setForgot(false)} phone={phone} />
    </div>
  );
}
