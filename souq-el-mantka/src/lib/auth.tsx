import { createContext, useCallback, useContext, useEffect, useState, ReactNode } from 'react';
import type { Session } from '@supabase/supabase-js';
import { supabase, isConfigured, PHONE_EMAIL_DOMAIN, syncServerClock } from './supabase';
import { normalizePhone } from './format';
import type { Profile, Role } from './types';

interface AuthCtx {
  ready: boolean;
  session: Session | null;
  profile: Profile | null;
  roles: Role[];
  hasRole: (r: Role) => boolean;
  refresh: () => Promise<void>;
  signUpPassword: (fullName: string, phone: string, password: string) => Promise<{ needsConfirmation: boolean }>;
  signInPassword: (phone: string, password: string) => Promise<void>;
  sendOtp: (phone: string, fullName?: string) => Promise<void>;
  verifyOtp: (phone: string, code: string) => Promise<void>;
  signOut: () => Promise<void>;
}
const Ctx = createContext<AuthCtx>(null as unknown as AuthCtx);
const aliasEmail = (phone: string) => `${normalizePhone(phone)}@${PHONE_EMAIL_DOMAIN}`;

export function AuthProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(!isConfigured);
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [roles, setRoles] = useState<Role[]>([]);

  const load = useCallback(async (s: Session | null) => {
    if (!s) { setProfile(null); setRoles([]); return; }
    const [p, r] = await Promise.all([
      supabase.from('profiles').select('*').eq('id', s.user.id).maybeSingle(),
      supabase.rpc('my_roles'),
    ]);
    setProfile((p.data as Profile) ?? null);
    setRoles(((r.data as Role[]) ?? []));
  }, []);

  useEffect(() => {
    if (!isConfigured) return;
    syncServerClock();
    supabase.auth.getSession().then(async ({ data }) => {
      setSession(data.session);
      try { await load(data.session); } catch { /* offline: roles load later */ }
    }).catch(() => { /* never block the app on a failed session read */ }).finally(() => setReady(true));
    const { data: sub } = supabase.auth.onAuthStateChange((_e, s) => {
      setSession(s);
      // defer DB calls out of the auth callback (supabase-js recommendation)
      setTimeout(() => { load(s); }, 0);
    });
    return () => sub.subscription.unsubscribe();
  }, [load]);

  const value: AuthCtx = {
    ready, session, profile, roles,
    hasRole: (r) => roles.includes(r),
    refresh: () => load(session),
    async signUpPassword(fullName, phone, password) {
      const p = normalizePhone(phone);
      const { data, error } = await supabase.auth.signUp({
        email: aliasEmail(p), password, options: { data: { full_name: fullName.trim(), phone: p } },
      });
      if (error) throw new Error(error.message);
      return { needsConfirmation: !data.session };
    },
    async signInPassword(phone, password) {
      const { error } = await supabase.auth.signInWithPassword({ email: aliasEmail(phone), password });
      if (error) throw new Error(error.message);
    },
    async sendOtp(phone, fullName) {
      const { error } = await supabase.auth.signInWithOtp({
        phone: '+' + normalizePhone(phone),
        options: { data: fullName ? { full_name: fullName.trim(), phone: normalizePhone(phone) } : undefined },
      });
      if (error) throw new Error(error.message);
    },
    async verifyOtp(phone, code) {
      const { error } = await supabase.auth.verifyOtp({ phone: '+' + normalizePhone(phone), token: code.trim(), type: 'sms' });
      if (error) throw new Error(error.message);
    },
    async signOut() { await supabase.auth.signOut(); },
  };
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
export const useAuth = () => useContext(Ctx);
