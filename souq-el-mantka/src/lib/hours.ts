import type { DayKey, WorkingHours } from './types';
export const DAYS: { key: DayKey; ar: string; en: string }[] = [
  { key: 'sat', ar: 'السبت', en: 'Saturday' }, { key: 'sun', ar: 'الأحد', en: 'Sunday' },
  { key: 'mon', ar: 'الاثنين', en: 'Monday' }, { key: 'tue', ar: 'الثلاثاء', en: 'Tuesday' },
  { key: 'wed', ar: 'الأربعاء', en: 'Wednesday' }, { key: 'thu', ar: 'الخميس', en: 'Thursday' },
  { key: 'fri', ar: 'الجمعة', en: 'Friday' },
];
export const defaultHours = (): WorkingHours =>
  Object.fromEntries(DAYS.map((d) => [d.key, { open: '09:00', close: '23:00', closed: false }])) as WorkingHours;
export function fmt12(t: string, lang: 'ar' | 'en') {
  const [h, m] = t.split(':').map(Number);
  const pm = h >= 12; const hh = h % 12 || 12;
  return `${hh}:${String(m).padStart(2, '0')} ${lang === 'ar' ? (pm ? 'م' : 'ص') : pm ? 'PM' : 'AM'}`;
}
