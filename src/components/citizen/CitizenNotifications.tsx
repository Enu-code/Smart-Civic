import { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Bell, CheckCheck, CheckCircle2, X } from 'lucide-react';
import { timeAgo } from '../../utils/helpers';
import { useCitizenNotifications } from './useCitizenNotifications';
import '../../styles/CitizenNotifications.css';

export function CitizenNotificationBell({ enabled }: { enabled: boolean }) {
  const { notifications, unreadCount, markRead, markAllRead } = useCitizenNotifications(enabled);
  const [open, setOpen] = useState(false);

  return (
    <div className="citizen-notif-wrap">
      <button
        type="button" className="theme-toggle citizen-notif-bell" aria-label={`Notifications${unreadCount ? ` (${unreadCount} unread)` : ''}`}
        onClick={() => setOpen(value => !value)}
      >
        <Bell size={18} />
        {unreadCount > 0 && <span className="citizen-notif-badge">{unreadCount > 9 ? '9+' : unreadCount}</span>}
      </button>
      <AnimatePresence>
        {open && (
          <>
            <motion.div className="citizen-notif-scrim" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setOpen(false)} />
            <motion.aside
              className="citizen-notif-drawer" role="dialog" aria-label="Your notifications"
              initial={{ opacity: 0, y: -12, scale: .97 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: -10, scale: .98 }}
              transition={{ type: 'spring', stiffness: 340, damping: 28 }}
            >
              <header>
                <div><p>CIVICSENSE</p><h2>Notifications</h2></div>
                <div className="citizen-notif-drawer-actions">
                  {unreadCount > 0 && <button type="button" onClick={() => void markAllRead()}><CheckCheck size={14} /> Mark all read</button>}
                  <button type="button" className="citizen-notif-close" onClick={() => setOpen(false)} aria-label="Close notifications"><X size={15} /></button>
                </div>
              </header>
              <div className="citizen-notif-list">
                {notifications.length === 0 && (
                  <div className="citizen-notif-empty"><Bell size={22} /><p>No notifications yet. You'll hear from us when your report is verified and marked Done.</p></div>
                )}
                {notifications.map(item => (
                  <button
                    key={item.id} type="button"
                    className={`citizen-notif-card ${item.is_read ? '' : 'unread'}`}
                    onClick={() => { if (!item.is_read) void markRead(item.id); }}
                  >
                    <span className="citizen-notif-icon"><CheckCircle2 size={16} /></span>
                    <span className="citizen-notif-copy">
                      <strong>{item.title}</strong>
                      <span>{item.message}</span>
                      <time>{timeAgo(item.created_at)}</time>
                    </span>
                    {!item.is_read && <i className="citizen-notif-dot" aria-label="Unread" />}
                  </button>
                ))}
              </div>
            </motion.aside>
          </>
        )}
      </AnimatePresence>
    </div>
  );
}