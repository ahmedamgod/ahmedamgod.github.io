import { useNavigate } from 'react-router-dom';
import { Bell } from 'lucide-react';
import { useLang } from '../../lib/i18n';
import { useAuth } from '../../lib/auth';
import { useNotifications } from '../../lib/notify';
import { timeAgo } from '../../lib/format';
import { stopAlarm } from '../../lib/sound';
import { Empty } from '../../components/ui';

export default function Notifications() {
  const { tr, lang } = useLang();
  const { items, markAllRead, markRead } = useNotifications();
  const { hasRole } = useAuth();
  const nav = useNavigate();

  function open(n: (typeof items)[number]) {
    markRead(n.id); stopAlarm();
    if (n.type === 'new_offer') { nav('/feed?type=offer'); return; }
    if (n.type === 'courier_assigned') { nav('/courier'); return; }
    if (n.type === 'password_reset') { nav('/account'); return; }
    if (['prepay_waiting', 'prepay_reference'].includes(n.type)) { nav('/control?view=prepay'); return; }
    if (n.type === 'courier_on_way' && hasRole('merchant')) { nav('/merchant/orders'); return; }
    if (n.type === 'post_comment') { nav('/merchant/posts'); return; }
    if (n.type === 'receipt_disputed') {
      if (hasRole('super_admin')) nav('/admin/orders?f=disputed');
      else if (hasRole('support') && n.order_id) nav(`/control?order=${n.order_id}`);
      else if (hasRole('merchant')) nav('/merchant/orders');
      else if (hasRole('courier')) nav('/courier');
      return;
    }
    if (!n.order_id) return;
    if (['new_order', 'order_reminder', 'confirm_in_app', 'order_escalated_merchant', 'order_cancelled'].includes(n.type) && hasRole('merchant')) nav('/merchant/orders');
    else if (['order_escalated', 'order_supervisor_alert', 'escalation_assigned', 'escalation_resolved'].includes(n.type)) nav(`/control?order=${n.order_id}`);
    else nav(`/orders/${n.order_id}`);
  }
  return (
    <div className="page page-narrow">
      <div className="row-between"><h1>{tr('الإشعارات', 'Notifications')}</h1>
        {items.some((i) => !i.is_read) && <button className="btn btn-ghost btn-sm" onClick={markAllRead}>{tr('تعليم الكل كمقروء', 'Mark all read')}</button>}</div>
      {!items.length ? <Empty icon={<Bell size={32} />} title={tr('مفيش إشعارات', 'No notifications')} /> : (
        <div className="list">
          {items.map((n) => (
            <div key={n.id} className={`notif ${n.is_read ? '' : 'unread'} ${n.priority === 'critical' ? 'crit' : ''}`} onClick={() => open(n)} role="button" tabIndex={0}>
              <span className="nd" />
              <div>
                <b>{lang === 'en' && typeof n.data?.title_en === 'string' ? (n.data.title_en as string) : n.title}</b>
                {n.body && <p style={{ margin: '.15rem 0' }}>{n.body}</p>}
                <small className="muted">{timeAgo(n.created_at, tr)}</small>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
