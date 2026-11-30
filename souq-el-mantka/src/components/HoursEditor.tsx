import { useLang } from '../lib/i18n';
import { DAYS } from '../lib/hours';
import type { WorkingHours } from '../lib/types';

export function HoursEditor({ value, onChange }: { value: WorkingHours; onChange: (v: WorkingHours) => void }) {
  const { tr, lang } = useLang();
  return (
    <div>
      {DAYS.map((d) => {
        const h = value[d.key] ?? { open: '09:00', close: '23:00', closed: false };
        const set = (p: Partial<typeof h>) => onChange({ ...value, [d.key]: { ...h, ...p } });
        return (
          <div className="hours-row" key={d.key}>
            <b>{lang === 'ar' ? d.ar : d.en}</b>
            <input className="input" type="time" value={h.open} disabled={h.closed} onChange={(e) => set({ open: e.target.value })} aria-label={tr('يفتح', 'Opens')} />
            <input className="input" type="time" value={h.close} disabled={h.closed} onChange={(e) => set({ close: e.target.value })} aria-label={tr('يقفل', 'Closes')} />
            <label className="check" style={{ margin: 0 }}><input type="checkbox" checked={!!h.closed} onChange={(e) => set({ closed: e.target.checked })} />{tr('إجازة', 'Off')}</label>
          </div>
        );
      })}
      <small className="muted">{tr('لو وقت القفل أصغر من الفتح يبقى المحل بيقفل بعد نص الليل. نفس الوقت = 24 ساعة.', 'Close earlier than open = closes after midnight. Same time = 24h.')}</small>
    </div>
  );
}
