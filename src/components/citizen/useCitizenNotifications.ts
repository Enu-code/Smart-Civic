import { useCallback, useEffect, useState } from 'react';
import { CitizenNotificationsApi, type CitizenNotificationRecord } from '../../api';
import { safeSetItem } from '../../utils/storage';

const CACHE_KEY = 'civicsense_citizen_notifications';

type NotificationCache = { notifications: CitizenNotificationRecord[]; unreadCount: number };
let memoryCache: NotificationCache | null = null;

function readCache(): NotificationCache {
  if (memoryCache) return memoryCache;
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as { notifications?: CitizenNotificationRecord[]; unreadCount?: number };
      memoryCache = { notifications: parsed.notifications ?? [], unreadCount: parsed.unreadCount ?? 0 };
      return memoryCache;
    }
  } catch { /* Cache is best-effort; the API remains authoritative. */ }
  return { notifications: [], unreadCount: 0 };
}

function writeCache(notifications: CitizenNotificationRecord[], unreadCount: number) {
  memoryCache = { notifications, unreadCount };
  safeSetItem(CACHE_KEY, JSON.stringify(memoryCache));
}

export function useCitizenNotifications(enabled: boolean) {
  const [notifications, setNotifications] = useState<CitizenNotificationRecord[]>(() => readCache().notifications);
  const [unreadCount, setUnreadCount] = useState(() => readCache().unreadCount);

  const refresh = useCallback(async () => {
    try {
      const data = await CitizenNotificationsApi.list();
      setNotifications(data.notifications);
      setUnreadCount(data.unread_count);
      writeCache(data.notifications, data.unread_count);
    } catch { /* Keep the cached view when the API is unreachable. */ }
  }, []);

  useEffect(() => {
    if (!enabled) return;
    const initial = window.setTimeout(() => void refresh(), 0);
    const timer = window.setInterval(() => void refresh(), 20000);
    return () => { window.clearTimeout(initial); window.clearInterval(timer); };
  }, [enabled, refresh]);

  const markRead = useCallback(async (id: string) => {
    setNotifications(current => {
      const next = current.map(item => item.id === id ? { ...item, is_read: true } : item);
      const unread = next.filter(item => !item.is_read).length;
      setUnreadCount(unread);
      writeCache(next, unread);
      return next;
    });
    try { await CitizenNotificationsApi.markRead(id); } catch { void refresh(); }
  }, [refresh]);

  const markAllRead = useCallback(async () => {
    setNotifications(current => {
      const next = current.map(item => ({ ...item, is_read: true }));
      setUnreadCount(0);
      writeCache(next, 0);
      return next;
    });
    try { await CitizenNotificationsApi.markAllRead(); } catch { void refresh(); }
  }, [refresh]);

  return { notifications, unreadCount, markRead, markAllRead, refresh };
}