import { RefreshCw } from 'lucide-react';
import { useLang } from '../lib/i18n';
import { applyUpdate, useUpdate } from '../lib/update';

/** Shown on every screen as soon as a new version is published. */
export function UpdateBar() {
  const { tr } = useLang();
  const u = useUpdate();
  if (!u.available) return null;
  return (
    <div className="update-bar" role="status">
      <RefreshCw size={18} />
      <span>{tr(`تحديث جديد متاح${u.remote?.version ? ` (${u.remote.version})` : ''}`, `New update available${u.remote?.version ? ` (${u.remote.version})` : ''}`)}</span>
      <button className="btn btn-orange btn-sm" onClick={applyUpdate}>{tr('تحديث الآن', 'Update now')}</button>
    </div>
  );
}
