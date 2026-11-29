import { useState } from 'react';
import { useApp } from '../../context/AppContext';
import { Bell, Search, Check, LogOut } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { logoutFromBackend } from '../../api';

export default function Topbar() {
  const { state, dispatch } = useApp();
  const navigate = useNavigate();
  const [showNotifs, setShowNotifs] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const unreadCount = state.notifications.filter(n => !n.read).length;

  return (
    <header className="h-16 bg-deep/80 backdrop-blur-xl border-b border-border flex items-center justify-between px-6 sticky top-0 z-30">
      {/* Search */}
      <div className="relative w-80">
        <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-text-dim" />
        <input
          type="text"
          placeholder="Search complaints, locations..."
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          className="w-full bg-surface border border-border rounded-md pl-10 pr-4 py-2 text-sm text-text placeholder:text-text-dim focus:outline-none focus:border-teal/40 focus:ring-1 focus:ring-teal/20 transition-all"
        />
      </div>

      {/* Right side */}
      <div className="flex items-center gap-4">
        {/* Notification bell */}
        <div className="relative">
          <button
            onClick={() => setShowNotifs(!showNotifs)}
            className="relative p-2 rounded-md text-text-muted hover:text-text hover:bg-surface transition-all"
          >
            <Bell size={18} />
            {unreadCount > 0 && (
              <span className="absolute -top-0.5 -right-0.5 w-4 h-4 bg-danger text-white text-[10px] font-bold rounded-full flex items-center justify-center animate-pulse">
                {unreadCount}
              </span>
            )}
          </button>

          {/* Notification dropdown */}
          <AnimatePresence>
            {showNotifs && (
              <motion.div
                initial={{ opacity: 0, y: -8, scale: 0.95 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -8, scale: 0.95 }}
                transition={{ duration: 0.2 }}
                className="absolute right-0 top-12 w-96 bg-surface border border-border rounded-lg shadow-2xl overflow-hidden z-50"
              >
                <div className="flex items-center justify-between p-4 border-b border-border">
                  <h3 className="text-sm font-display font-semibold">Notifications</h3>
                  <button
                    onClick={() => dispatch({ type: 'CLEAR_NOTIFICATIONS' })}
                    className="text-xs text-teal hover:text-teal/80 font-medium"
                  >
                    Mark all read
                  </button>
                </div>
                <div className="max-h-80 overflow-y-auto">
                  {state.notifications.map((notif) => (
                    <div
                      key={notif.id}
                      className={`flex items-start gap-3 p-4 border-b border-border/50 hover:bg-elevated/50 transition-colors cursor-pointer ${
                        !notif.read ? 'bg-teal/[0.03]' : ''
                      }`}
                      onClick={() => dispatch({ type: 'MARK_NOTIFICATION_READ', payload: notif.id })}
                    >
                      <div className={`w-2 h-2 rounded-full mt-1.5 flex-shrink-0 ${
                        notif.type === 'success' ? 'bg-teal' : notif.type === 'warning' ? 'bg-amber' : 'bg-info'
                      }`} />
                      <div className="flex-1 min-w-0">
                        <p className="text-sm text-text leading-snug">{notif.message}</p>
                        <p className="text-xs text-text-dim mt-1">{notif.time}</p>
                      </div>
                      {!notif.read && (
                        <Check size={14} className="text-teal flex-shrink-0 mt-0.5" />
                      )}
                    </div>
                  ))}
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* User */}
        <div className="flex items-center gap-3 pl-4 border-l border-border">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-md bg-elevated flex items-center justify-center text-lg">
              {state.currentUser?.avatar}
            </div>
            <div className="hidden md:block">
              <p className="text-sm font-medium text-text leading-tight">{state.currentUser?.name}</p>
              <p className="text-[10px] text-text-dim font-mono uppercase tracking-wider">{state.role}</p>
            </div>
          </div>
          <button
            onClick={async () => { try { await logoutFromBackend(); } catch { /* Local token is cleared by the API client. */ } dispatch({ type: 'CLEAR_AUTH' }); navigate('/', { replace: true }); }}
            className="ml-2 p-2 rounded-md text-text-muted hover:text-danger hover:bg-danger/10 transition-all flex items-center gap-2"
            title="Log out"
          >
            <LogOut size={16} />
          </button>
        </div>
      </div>
    </header>
  );
}
