import { useEffect, useState } from 'react';
import { Bell, CheckCheck } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { extractErrorMessage, notificationService } from '../../services/api';
import { formatDateTime } from '../../utils/format';
import PageHeader from '../../components/common/PageHeader';
import StatusBadge from '../../components/common/StatusBadge';
import { useToast } from '../../components/common/ToastProvider';

export default function NotificationsPage() {
  const { activeBusiness } = useAuth();
  const toast = useToast();
  const [items, setItems] = useState([]);

  const load = async () => {
    try {
      const res = await notificationService.list();
      setItems(res.items || []);
    } catch (err) {
      toast.error(extractErrorMessage(err));
    }
  };

  useEffect(() => {
    if (activeBusiness?.id) load();
  }, [activeBusiness?.id]);

  const handleMarkAll = async () => {
    try {
      await notificationService.markAllRead();
      toast.success('All alerts marked as read');
      await load();
    } catch (err) {
      toast.error(extractErrorMessage(err));
    }
  };

  const handleMarkOne = async (id) => {
    try {
      await notificationService.markRead(id);
      await load();
    } catch (err) {
      toast.error(extractErrorMessage(err));
    }
  };

  return (
    <>
      <PageHeader
        title="Notifications & Alerts"
        subtitle="Low-stock warnings, out-of-stock alerts, expiry notices, and purchase updates."
        actions={
          <button type="button" className="select-btn" onClick={handleMarkAll}>
            <CheckCheck size={15} /> Mark All Read
          </button>
        }
      />

      <section className="panel">
        <div className="notif-list">
          {items.length === 0 ? (
            <div className="muted-cell">No notifications yet.</div>
          ) : (
            items.map((n) => (
              <div key={n.id} className={n.is_read ? 'notif-row' : 'notif-row unread'}>
                <div className="report-icon"><Bell size={18} /></div>
                <div className="notif-body">
                  <div className="notif-top">
                    <strong>{n.title}</strong>
                    <StatusBadge status={n.type} />
                  </div>
                  <p>{n.message}</p>
                  <small className="muted">{formatDateTime(n.created_at)}</small>
                </div>
                {!n.is_read && (
                  <button type="button" className="select-btn" onClick={() => handleMarkOne(n.id)}>
                    Mark read
                  </button>
                )}
              </div>
            ))
          )}
        </div>
      </section>
    </>
  );
}

