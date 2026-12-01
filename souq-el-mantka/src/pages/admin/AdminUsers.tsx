import { useState } from 'react';
import { supabase, must, rpc } from '../../lib/supabase';
import { useLang } from '../../lib/i18n';
import { useAuth } from '../../lib/auth';
import { useQuery } from '../../lib/data';
import { dateTime, localPhone, waHref } from '../../lib/format';
import { PasswordInput } from '../../components/Password';
import type { Role } from '../../lib/types';
import { Badge, Empty, Modal, Spinner, useAction } from '../../components/ui';

interface U { id: string; full_name: string; phone: string | null; email: string | null; is_suspended: boolean; roles: Role[]; created_at: string }
const ROLES: Role[] = ['customer', 'merchant', 'support', 'super_admin'];

export function roleName(r: Role, tr: (a: string, b: string) => string) {
  return { customer: tr('عميل', 'Customer'), merchant: tr('تاجر', 'Merchant'), support: tr('خدمة عملاء/متابعة', 'Customer service'), super_admin: tr('مدير عام', 'Super admin'), courier: tr('طيار', 'Courier') }[r];
}

export function AdminUsers() {
  const { tr, lang } = useLang();
  const { session } = useAuth();
  const [q, setQ] = useState('');
  const [term, setTerm] = useState('');
  const { busy, run } = useAction();
  const list = useQuery(() => rpc<U[]>('admin_find_user', { p_query: term }), [term]);
  const [pwFor, setPwFor] = useState<U | null>(null);
  const [pw, setPw] = useState('');
  const [pwDone, setPwDone] = useState(false);
  const openPw = (u: U) => { setPwFor(u); setPwDone(false); setPw(String(Math.floor(10000000 + Math.random() * 90000000))); };
  return (
    <div>
      <div className="alert alert-info">{tr('لو حد نسي كلمة السر: دوّر عليه برقمه ودوس 🔑 واديله كلمة سر جديدة، وابعتهاله على واتساب.', 'If someone forgot their password: find them by phone, tap 🔑 and send them the new one on WhatsApp.')}</div>
      <form className="row" style={{ marginBottom: '1rem' }} onSubmit={(e) => { e.preventDefault(); setTerm(q); }}>
        <input className="input" style={{ maxWidth: 340 }} value={q} onChange={(e) => setQ(e.target.value)} placeholder={tr('بحث بالاسم أو رقم الموبايل', 'Search name or phone')} />
        <button className="btn">{tr('بحث', 'Search')}</button>
      </form>
      {list.loading ? <Spinner /> : !list.data?.length ? <Empty title={tr('مفيش نتائج', 'No results')} /> : (
        <div className="table-wrap"><table className="table">
          <thead><tr><th>{tr('الاسم', 'Name')}</th><th>{tr('الموبايل', 'Phone')}</th><th>{tr('الأدوار', 'Roles')}</th><th>{tr('التسجيل', 'Joined')}</th><th>{tr('الحالة', 'Status')}</th><th></th></tr></thead>
          <tbody>{list.data.map((u) => (
            <tr key={u.id}>
              <td><b>{u.full_name || '—'}</b></td><td className="ltr">{localPhone(u.phone)}</td>
              <td><div className="row" style={{ gap: '.25rem' }}>{ROLES.map((r) => {
                const has = u.roles.includes(r);
                return <button key={r} className={`badge ${has ? 'badge-brand' : 'badge-muted'}`} style={{ border: 'none', cursor: 'pointer' }} disabled={!!busy || (r === 'super_admin' && u.id === session?.user.id)}
                  title={has ? tr('اضغط للإزالة', 'Click to revoke') : tr('اضغط للإضافة', 'Click to grant')}
                  onClick={() => confirm(`${has ? tr('إزالة', 'Revoke') : tr('منح', 'Grant')} ${roleName(r, tr)}؟`) && run(u.id + r, async () => { await rpc('admin_set_role', { p_user: u.id, p_role: r, p_grant: !has }); list.reload(true); }, tr('تم', 'Done'))}>
                  {has ? '✓ ' : '+ '}{roleName(r, tr)}</button>;
              })}</div></td>
              <td><small>{dateTime(u.created_at, lang)}</small></td>
              <td>{u.is_suspended ? <Badge tone="danger">{tr('موقوف', 'Suspended')}</Badge> : <Badge tone="ok">{tr('نشط', 'Active')}</Badge>}</td>
              <td><div className="row" style={{ gap: '.3rem', flexWrap: 'nowrap' }}>
                <button className="btn btn-sm btn-soft" title={tr('كلمة سر جديدة', 'New password')} onClick={() => openPw(u)}>🔑</button>
                {u.id !== session?.user.id && <button className={`btn btn-sm ${u.is_suspended ? 'btn-soft' : 'btn-ghost'}`} disabled={!!busy}
                onClick={() => run(u.id, async () => { await rpc('admin_set_suspended', { p_user: u.id, p_suspended: !u.is_suspended }); list.reload(true); })}>
                {u.is_suspended ? tr('تفعيل', 'Unsuspend') : tr('إيقاف', 'Suspend')}</button>}</div></td>
            </tr>))}</tbody>
        </table></div>
      )}
      <Modal open={!!pwFor} onClose={() => setPwFor(null)} title={`🔑 ${tr('كلمة سر جديدة لـ', 'New password for')} ${pwFor?.full_name || localPhone(pwFor?.phone)}`}>
        {!pwDone ? (<>
          <p className="muted">{tr('اتأكد إن اللي طالب ده هو صاحب الحساب فعلاً (يكلمك من نفس الرقم). الحساب هيتقفل على أي جهاز تاني فاتح بيه.', 'Make sure the request comes from the account owner (same number). Other devices will be signed out.')}</p>
          <label className="field"><span>{tr('كلمة السر الجديدة (8 على الأقل)', 'New password (min 8)')}</span><PasswordInput value={pw} onChange={setPw} /></label>
          <button className="btn btn-block" disabled={pw.length < 8 || !!busy} onClick={() => run('pw', async () => { await rpc('admin_set_user_password', { p_user: pwFor!.id, p_password: pw }); setPwDone(true); }, tr('اتغيرت كلمة السر', 'Password changed'))}>{tr('حفظ كلمة السر', 'Set password')}</button>
        </>) : (<>
          <div className="alert alert-ok">{tr('تم. كلمة السر الجديدة:', 'Done. New password:')} <b className="ltr" style={{ userSelect: 'all' }}>{pw}</b></div>
          {pwFor?.phone && <a className="btn btn-block" style={{ background: '#25D366' }} target="_blank" rel="noopener"
            href={waHref(pwFor.phone, tr(`أهلاً ${pwFor.full_name || ''}، كلمة السر الجديدة لحسابك في سوق المنطقة: ${pw}\nادخل بيها وغيّرها من "حسابي" ← تغيير كلمة السر.`, `Your new Souq El Mantka password: ${pw}\nSign in and change it from My account.`))}>
            {tr('ابعتها له على واتساب', 'Send on WhatsApp')}</a>}
          <button className="btn btn-ghost btn-block" style={{ marginTop: '.5rem' }} onClick={() => setPwFor(null)}>{tr('تمام', 'Close')}</button>
        </>)}
      </Modal>
    </div>
  );
}

interface Emp { user_id: string; employee_code: string | null; is_supervisor: boolean; is_active: boolean; can_cancel_on_customer_request: boolean; created_at: string; profiles?: { full_name: string; phone: string } }

export function AdminEmployees() {
  const { tr } = useLang();
  const { busy, run } = useAction();
  const [addOpen, setAddOpen] = useState(false);
  const [phone, setPhone] = useState('');
  const [found, setFound] = useState<U | null>(null);
  const [code, setCode] = useState('');
  const [sup, setSup] = useState(false);
  const list = useQuery(async () => {
    const emps = must(await supabase.from('support_employees').select('*').order('created_at')) as Emp[];
    const ids = emps.map((e) => e.user_id);
    const users = ids.length ? must(await supabase.from('profiles').select('id,full_name,phone').in('id', ids)) as Pick<U, 'id' | 'full_name' | 'phone'>[] : [];
    return emps.map((e) => ({ ...e, user: users.find((u) => u.id === e.user_id) }));
  }, []);
  const update = (e: Emp, patch: Partial<Emp>) => run(e.user_id, async () => {
    const v = { ...e, ...patch };
    await rpc('admin_update_employee', { p_user: e.user_id, p_code: v.employee_code, p_supervisor: v.is_supervisor, p_active: v.is_active, p_can_cancel: v.can_cancel_on_customer_request });
    list.reload(true);
  }, tr('تم الحفظ', 'Saved'));

  return (
    <div>
      <div className="alert alert-info">{tr('الموظف بيسجل حساب عادي من التطبيق، وبعدين تضيفه هنا برقم موبايله. موظف المتابعة يقدر يتصل ويسجل المكالمات لكن ميقدرش يقبل/يرفض أي طلب.', 'Employees register a normal account in the app, then you add them here by phone. Support staff can call and log, but never accept/reject orders.')}</div>
      <button className="btn" style={{ marginBottom: '1rem' }} onClick={() => { setAddOpen(true); setFound(null); setPhone(''); }}>{tr('+ إضافة موظف متابعة', '+ Add support employee')}</button>
      {list.loading ? <Spinner /> : !list.data?.length ? <Empty title={tr('مفيش موظفين', 'No employees')} /> : (
        <div className="table-wrap"><table className="table">
          <thead><tr><th>{tr('الموظف', 'Employee')}</th><th>{tr('كود', 'Code')}</th><th>{tr('مشرف', 'Supervisor')}</th><th>{tr('يقدر يلغي بطلب العميل', 'Can cancel on customer request')}</th><th>{tr('نشط', 'Active')}</th></tr></thead>
          <tbody>{list.data.map((e) => (
            <tr key={e.user_id}>
              <td><b>{e.user?.full_name}</b><br /><small className="ltr muted">{localPhone(e.user?.phone)}</small></td>
              <td><input className="input" style={{ maxWidth: 120, minHeight: 34 }} defaultValue={e.employee_code ?? ''} onBlur={(ev) => ev.target.value !== (e.employee_code ?? '') && update(e, { employee_code: ev.target.value })} /></td>
              <td><input type="checkbox" checked={e.is_supervisor} disabled={busy === e.user_id} onChange={() => update(e, { is_supervisor: !e.is_supervisor })} /></td>
              <td><input type="checkbox" checked={e.can_cancel_on_customer_request} disabled={busy === e.user_id} onChange={() => update(e, { can_cancel_on_customer_request: !e.can_cancel_on_customer_request })} /></td>
              <td><input type="checkbox" checked={e.is_active} disabled={busy === e.user_id} onChange={() => update(e, { is_active: !e.is_active })} /></td>
            </tr>))}</tbody>
        </table></div>
      )}
      <Modal open={addOpen} onClose={() => setAddOpen(false)} title={tr('إضافة موظف', 'Add employee')}
        footer={found && <button className="btn" disabled={!!busy} onClick={() => run('add', async () => {
          await rpc('admin_update_employee', { p_user: found.id, p_code: code, p_supervisor: sup, p_active: true, p_can_cancel: true });
          setAddOpen(false); list.reload(true);
        }, tr('تمت الإضافة', 'Added'))}>{tr('إضافة', 'Add')}</button>}>
        <div className="row" style={{ flexWrap: 'nowrap' }}>
          <input className="input" dir="ltr" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="01xxxxxxxxx" />
          <button className="btn btn-soft" onClick={async () => { const r = await rpc<U[]>('admin_find_user', { p_query: phone }); setFound(r[0] ?? null); if (!r[0]) alert(tr('مفيش مستخدم بالرقم ده — لازم يسجل الأول', 'No user with this phone — they must register first')); }}>{tr('بحث', 'Find')}</button>
        </div>
        {found && <div className="card" style={{ marginTop: '.8rem' }}><b>{found.full_name}</b> <span className="ltr muted">{localPhone(found.phone)}</span>
          <label className="field" style={{ marginTop: '.6rem' }}><span>{tr('كود الموظف', 'Employee code')}</span><input className="input" value={code} onChange={(e) => setCode(e.target.value)} /></label>
          <label className="check"><input type="checkbox" checked={sup} onChange={(e) => setSup(e.target.checked)} />{tr('مشرف (يستقبل تنبيه الـ 3 دقايق ويقدر يكلف الموظفين)', 'Supervisor (gets 3-minute alerts, can assign staff)')}</label></div>}
      </Modal>
    </div>
  );
}
