import { useState, useEffect, useCallback } from "react";
import { notificationService } from "../services/notification.service.js";
import { onSessionReset } from "../../../shared/api/sessionEvents.js";

let sharedNotificationsList = [];
let sharedUnreadCount = 0;
let sharedLogsList = [];
const notificationListeners = new Set();
let inFlightNotificationsPromise = null;
let inFlightLogsPromise = null;
let lastNotificationsFetchTimestamp = 0;
let lastLogsFetchTimestamp = 0;
const NOTIFICATIONS_CACHE_TTL_MS = 15000;

const computeUnreadCount = (list) =>
  list.filter((n) => !n.read && !n.isRead).length;

const notifyNotificationListeners = () => {
  notificationListeners.forEach((listener) =>
    listener({
      notifications: [...sharedNotificationsList],
      unreadCount: sharedUnreadCount,
      logs: [...sharedLogsList],
    })
  );
};

export const clearNotificationsCache = () => {
  sharedNotificationsList = [];
  sharedUnreadCount = 0;
  sharedLogsList = [];
  lastNotificationsFetchTimestamp = 0;
  lastLogsFetchTimestamp = 0;
  inFlightNotificationsPromise = null;
  inFlightLogsPromise = null;
  notifyNotificationListeners();
};

onSessionReset(clearNotificationsCache);

/**
 * Feature Hook: useNotifications
 * Connects directly to backend /api/notifications and /api/notifications/logs
 * with shared cross-component state, deduplication, and caching.
 */
export function useNotifications(options = {}) {
  const { autoFetch = true } = options;
  const [notifications, setNotifications] = useState(sharedNotificationsList);
  const [unreadCount, setUnreadCount] = useState(sharedUnreadCount);
  const [logs, setLogs] = useState(sharedLogsList);
  const [loading, setLoading] = useState(false);
  const [logsLoading, setLogsLoading] = useState(false);

  const fetchNotifications = useCallback(async (force = false) => {
    const isCacheValid =
      sharedNotificationsList.length > 0 &&
      Date.now() - lastNotificationsFetchTimestamp < NOTIFICATIONS_CACHE_TTL_MS;
    if (!force && isCacheValid) {
      return { notifications: sharedNotificationsList, unreadCount: sharedUnreadCount };
    }

    if (inFlightNotificationsPromise) {
      return inFlightNotificationsPromise;
    }

    inFlightNotificationsPromise = (async () => {
      try {
        if (sharedNotificationsList.length === 0) {
          setLoading(true);
        }
        const res = await notificationService.getNotifications();
        const list = res?.notifications || res?.data || [];
        if (Array.isArray(list)) {
          sharedNotificationsList = list;
          sharedUnreadCount =
            typeof res?.unreadCount === "number"
              ? res.unreadCount
              : computeUnreadCount(list);
          lastNotificationsFetchTimestamp = Date.now();
          notifyNotificationListeners();
        }
        return { notifications: sharedNotificationsList, unreadCount: sharedUnreadCount };
      } catch (err) {
        console.warn("Could not fetch notifications from backend:", err.message);
        throw err;
      } finally {
        setLoading(false);
        inFlightNotificationsPromise = null;
      }
    })();

    return inFlightNotificationsPromise;
  }, []);

  const fetchLogs = useCallback(async (force = false) => {
    const isCacheValid =
      sharedLogsList.length > 0 &&
      Date.now() - lastLogsFetchTimestamp < NOTIFICATIONS_CACHE_TTL_MS;
    if (!force && isCacheValid) {
      return sharedLogsList;
    }

    if (inFlightLogsPromise) {
      return inFlightLogsPromise;
    }

    inFlightLogsPromise = (async () => {
      try {
        if (sharedLogsList.length === 0) {
          setLogsLoading(true);
        }
        const res = await notificationService.getPersonalizedLogs();
        const list = res?.logs || res?.data || [];
        if (Array.isArray(list)) {
          sharedLogsList = list;
          lastLogsFetchTimestamp = Date.now();
          notifyNotificationListeners();
        }
        return sharedLogsList;
      } catch (err) {
        console.warn("Could not fetch personalized member logs:", err.message);
        throw err;
      } finally {
        setLogsLoading(false);
        inFlightLogsPromise = null;
      }
    })();

    return inFlightLogsPromise;
  }, []);

  useEffect(() => {
    const updateLocal = (state) => {
      setNotifications(state.notifications);
      setUnreadCount(state.unreadCount);
      setLogs(state.logs);
    };
    notificationListeners.add(updateLocal);

    if (autoFetch) {
      fetchNotifications().catch(() => {});
    }

    return () => {
      notificationListeners.delete(updateLocal);
    };
  }, [autoFetch, fetchNotifications]);

  const markAllAsRead = useCallback(async () => {
    sharedNotificationsList = sharedNotificationsList.map((n) => ({
      ...n,
      read: true,
      isRead: true,
      unread: false,
    }));
    sharedUnreadCount = 0;
    sharedLogsList = sharedLogsList.map((log) =>
      log.source === "notification" ? { ...log, isRead: true } : log
    );
    notifyNotificationListeners();

    try {
      await notificationService.markAllAsRead();
    } catch (err) {
      // optimistic state retained; next refresh reconciles
    }
  }, []);

  const markAsRead = useCallback(async (id) => {
    if (!id) return;

    sharedNotificationsList = sharedNotificationsList.map((n) =>
      (n.id || n._id) === id
        ? { ...n, read: true, isRead: true, unread: false }
        : n
    );
    sharedUnreadCount = computeUnreadCount(sharedNotificationsList);
    sharedLogsList = sharedLogsList.map((log) =>
      log.id === `notif-${id}` ? { ...log, isRead: true } : log
    );
    notifyNotificationListeners();

    try {
      await notificationService.markAsRead(id);
    } catch (err) {
      // optimistic state retained; next refresh reconciles
    }
  }, []);

  return {
    notifications,
    unreadCount,
    logs,
    loading,
    logsLoading,
    markAllAsRead,
    markAsRead,
    refreshNotifications: fetchNotifications,
    fetchLogs,
  };
}

export default useNotifications;
