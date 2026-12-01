import { createContext, ReactNode, useCallback, useContext, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Apple, Bike, Dumbbell, Home, Pill, Shirt, ShoppingBasket, Smartphone, Sparkles, Store, Tv, Utensils, Wrench,
  Star, X, Inbox, Loader2,
} from 'lucide-react';
import { useLang } from '../lib/i18n';
import { serverNow } from '../lib/supabase';
import { duration, errorMessage, statusLabel, statusTone } from '../lib/format';
import type { OrderStatus } from '../lib/types';

export const CATEGORY_ICONS: Record<string, typeof Store> = {
  'shopping-basket': ShoppingBasket, pill: Pill, utensils: Utensils, smartphone: Smartphone, shirt: Shirt, tv: Tv,
  apple: Apple, home: Home, bike: Bike, wrench: Wrench, sparkles: Sparkles, dumbbell: Dumbbell, store: Store,
};
export function CategoryIcon({ name, size = 22 }: { name: string; size?: number }) {
  const I = CATEGORY_ICONS[name] ?? Store;
  return <I size={size} aria-hidden />;
}

export function Spinner({ label }: { label?: string }) {
  return <div className="spinner-wrap" role="status"><Loader2 className="spin" size={28} />{label && <span>{label}</span>}</div>;
}
export function Empty({ title, hint, icon, action }: { title: string; hint?: string; icon?: ReactNode; action?: ReactNode }) {
  return (
    <div className="empty">
      <div className="empty-icon">{icon ?? <Inbox size={34} />}</div>
      <h3>{title}</h3>
      {hint && <p>{hint}</p>}
      {action}
    </div>
  );
}
export function ErrorBox({ error }: { error: string | null }) {
  if (!error) return null;
  return <div className="alert alert-danger" role="alert">{error}</div>;
}

export function Modal({ open, onClose, title, children, footer, wide }: {
  open: boolean; onClose: () => void; title: string; children: ReactNode; footer?: ReactNode; wide?: boolean;
}) {
  useEffect(() => {
    if (!open) return;
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [open, onClose]);
  if (!open) return null;
  // rendered at <body> level so animated / sticky ancestors can never cover or clip it
  return createPortal(
    <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={`modal ${wide ? 'modal-wide' : ''}`} role="dialog" aria-modal="true" aria-label={title}>
        <div className="modal-head">
          <h3>{title}</h3>
          <button className="icon-btn" onClick={onClose} aria-label="close"><X size={20} /></button>
        </div>
        <div className="modal-body">{children}</div>
        {footer && <div className="modal-foot">{footer}</div>}
      </div>
    </div>,
    document.body,
  );
}

export function StatusBadge({ status }: { status: OrderStatus }) {
  const { tr } = useLang();
  return <span className={`badge badge-${statusTone(status)}`}>{statusLabel(status, tr)}</span>;
}
export function Badge({ tone = 'muted', children }: { tone?: 'ok' | 'warn' | 'danger' | 'info' | 'muted' | 'brand'; children: ReactNode }) {
  return <span className={`badge badge-${tone}`}>{children}</span>;
}

export function Stars({ value, count }: { value: number; count?: number }) {
  return (
    <span className="stars" aria-label={`${value} / 5`}>
      <Star size={14} fill="currentColor" /> {Number(value || 0).toFixed(1)}
      {count !== undefined && <small> ({count})</small>}
    </span>
  );
}
export function StarInput({ value, onChange }: { value: number; onChange: (v: number) => void }) {
  return (
    <div className="star-input" role="radiogroup">
      {[1, 2, 3, 4, 5].map((n) => (
        <button key={n} type="button" role="radio" aria-checked={value === n} onClick={() => onChange(n)}
          className={n <= value ? 'on' : ''}><Star size={30} fill={n <= value ? 'currentColor' : 'none'} /></button>
      ))}
    </div>
  );
}

/** Live clock based on the DATABASE clock (skew-corrected), not the device clock. */
export function useServerTick(ms = 1000) {
  const [now, setNow] = useState(serverNow());
  useEffect(() => { const t = setInterval(() => setNow(serverNow()), ms); return () => clearInterval(t); }, [ms]);
  return now;
}
export function Elapsed({ since, warnAt, dangerAt }: { since: string; warnAt?: number; dangerAt?: number }) {
  const now = useServerTick();
  const { lang } = useLang();
  const sec = (now - new Date(since).getTime()) / 1000;
  const cls = dangerAt && sec >= dangerAt ? 'timer danger' : warnAt && sec >= warnAt ? 'timer warn' : 'timer';
  return <span className={cls}>{duration(sec, lang)}</span>;
}
/** Visual countdown to escalation. The escalation itself is executed by the server. */
export function ResponseCountdown({ createdAt, limit }: { createdAt: string; limit: number }) {
  const now = useServerTick(250);
  const { tr } = useLang();
  const left = limit - (now - new Date(createdAt).getTime()) / 1000;
  const pct = Math.max(0, Math.min(100, (left / limit) * 100));
  return (
    <div className="countdown">
      <div className="countdown-bar"><span style={{ width: `${pct}%` }} className={left < limit / 2 ? 'late' : ''} /></div>
      <small>{left > 0 ? tr(`متبقي ${Math.ceil(left)} ثانية قبل التحويل للمتابعة`, `${Math.ceil(left)}s before escalation`)
        : tr('تم التحويل لفريق المتابعة — لسه تقدر ترد', 'Escalated to support — you can still respond')}</small>
    </div>
  );
}

export function StatCard({ label, value, icon, tone = 'brand', hint }: { label: string; value: ReactNode; icon?: ReactNode; tone?: string; hint?: string }) {
  return (
    <div className={`stat stat-${tone}`}>
      {icon && <div className="stat-icon">{icon}</div>}
      <div><div className="stat-value">{value}</div><div className="stat-label">{label}</div>{hint && <small className="muted">{hint}</small>}</div>
    </div>
  );
}

export function Bars({ data, label, valueFmt }: { data: { label: string; value: number }[]; label: string; valueFmt?: (n: number) => string }) {
  const max = Math.max(1, ...data.map((d) => d.value));
  return (
    <figure className="bars" aria-label={label}>
      <div className="bars-row">
        {data.map((d, i) => (
          <div key={i} className="bar-col" title={`${d.label}: ${valueFmt ? valueFmt(d.value) : d.value}`}>
            <span className="bar-val">{d.value ? (valueFmt ? valueFmt(d.value) : d.value) : ''}</span>
            <div className="bar" style={{ height: `${(d.value / max) * 100}%` }} />
            <span className="bar-label">{d.label}</span>
          </div>
        ))}
      </div>
      <figcaption>{label}</figcaption>
    </figure>
  );
}

export function Tabs<T extends string>({ value, onChange, items }: { value: T; onChange: (v: T) => void; items: { id: T; label: string; count?: number }[] }) {
  return (
    <div className="tabs" role="tablist">
      {items.map((it) => (
        <button key={it.id} role="tab" aria-selected={value === it.id} className={value === it.id ? 'active' : ''} onClick={() => onChange(it.id)}>
          {it.label}{it.count !== undefined && <span className="tab-count">{it.count}</span>}
        </button>
      ))}
    </div>
  );
}

// ---------------------------------------------------------------- toasts
type Toast = { id: number; text: string; tone: 'ok' | 'danger' | 'info' };
const ToastCtx = createContext<(text: string, tone?: Toast['tone']) => void>(() => {});
export function ToastProvider({ children }: { children: ReactNode }) {
  const [list, setList] = useState<Toast[]>([]);
  const show = useCallback((text: string, tone: Toast['tone'] = 'ok') => {
    const id = Date.now() + Math.random();
    setList((l) => [...l, { id, text, tone }]);
    setTimeout(() => setList((l) => l.filter((t) => t.id !== id)), 4200);
  }, []);
  return (
    <ToastCtx.Provider value={show}>
      {children}
      <div className="toasts" aria-live="polite">
        {list.map((t) => <div key={t.id} className={`toast toast-${t.tone}`}>{t.text}</div>)}
      </div>
    </ToastCtx.Provider>
  );
}
export const useToast = () => useContext(ToastCtx);

/** Small helper for async button actions with busy state + error toast. */
export function useAction() {
  const toast = useToast();
  const { tr } = useLang();
  const [busy, setBusy] = useState<string | null>(null);
  const run = useCallback(async (key: string, fn: () => Promise<unknown>, okMsg?: string) => {
    setBusy(key);
    try { await fn(); if (okMsg) toast(okMsg, 'ok'); return true; }
    catch (e) { toast(errorMessage(e, tr), 'danger'); return false; }
    finally { setBusy(null); }
  }, [toast, tr]);
  return { busy, run };
}
