/** Super admin "act as the shop owner": which shop the admin is managing from the merchant dashboard. */
const KEY = 'souq.actAs';
export interface ActAs { id: string; name: string }
export function getActAs(): ActAs | null {
  try { const v = JSON.parse(localStorage.getItem(KEY) ?? 'null'); return v && typeof v.id === 'string' ? v : null; } catch { return null; }
}
export function setActAs(v: ActAs | null) {
  try { if (v) localStorage.setItem(KEY, JSON.stringify(v)); else localStorage.removeItem(KEY); } catch { /* private mode */ }
}
