import { useEffect, useRef } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from './auth';
import type { Role } from './types';

/** Keeps the user in the workspace they chose (merchant, courier, ...) until they switch it themselves. */
const KEY = 'souq.workspace';
const WS: Record<string, { to: string; roles: Role[] }> = {
  merchant: { to: '/merchant', roles: ['merchant', 'super_admin'] },
  courier: { to: '/courier', roles: ['courier'] },
  control: { to: '/control', roles: ['support', 'super_admin'] },
  admin: { to: '/admin', roles: ['super_admin'] },
};

export function saveWorkspace(id: string) { try { localStorage.setItem(KEY, id); } catch { /* private mode */ } }
function loadWorkspace() { try { return localStorage.getItem(KEY); } catch { return null; } }

export function workspaceOf(path: string) {
  if (path.startsWith('/merchant/register')) return null;
  for (const id of Object.keys(WS)) if (path === WS[id].to || path.startsWith(WS[id].to + '/')) return id;
  return null;
}

export function useRememberWorkspace() {
  const loc = useLocation();
  const nav = useNavigate();
  const { ready, session, hasRole } = useAuth();
  const restored = useRef(false);

  // remember every visit to a work area
  useEffect(() => { const id = workspaceOf(loc.pathname); if (id) saveWorkspace(id); }, [loc.pathname]);

  // on app launch at the home page, go back to the saved work area
  useEffect(() => {
    if (restored.current || !ready) return;
    restored.current = true;
    if (loc.pathname !== '/' || !session) return;
    const ws = WS[loadWorkspace() ?? ''];
    if (ws && ws.roles.some(hasRole)) nav(ws.to, { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, session]);
}
