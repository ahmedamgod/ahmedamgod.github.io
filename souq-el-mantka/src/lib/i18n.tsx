import { createContext, useContext, useEffect, useMemo, useState, ReactNode } from 'react';

export type Lang = 'ar' | 'en';
interface Ctx {
  lang: Lang;
  setLang: (l: Lang) => void;
  /** inline bilingual string: tr('أهلاً', 'Hello') */
  tr: (ar: string, en: string) => string;
  /** pick name_ar / name_en (or any *_ar / *_en pair) from a record */
  pick: (o: Record<string, any> | null | undefined, field?: string) => string;
}
const LangCtx = createContext<Ctx>(null as unknown as Ctx);

function initial(): Lang {
  try { const v = localStorage.getItem('souq.lang'); if (v === 'en' || v === 'ar') return v; } catch { /* ignore */ }
  return 'ar';
}

export function LangProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>(initial);
  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
  }, [lang]);
  const value = useMemo<Ctx>(() => ({
    lang,
    setLang: (l) => { setLangState(l); try { localStorage.setItem('souq.lang', l); } catch { /* ignore */ } },
    tr: (ar, en) => (lang === 'ar' ? ar : en),
    pick: (o, field = 'name') => {
      if (!o) return '';
      const ar = o[`${field}_ar`] ?? o[field];
      const en = o[`${field}_en`];
      return lang === 'en' ? (en || ar || '') : (ar || en || '');
    },
  }), [lang]);
  return <LangCtx.Provider value={value}>{children}</LangCtx.Provider>;
}

export const useLang = () => useContext(LangCtx);
