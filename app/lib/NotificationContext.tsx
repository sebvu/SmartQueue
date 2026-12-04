"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import type { AppNotification } from "./types";
import { mockNotifications } from "./mockData";
import { apiGet, apiSend } from "./api";
import { toNotification, type ApiNotification } from "./apiMappers";
import { useSession } from "./SessionContext";

type NotificationType = AppNotification["type"];

type NotificationStatus = "loading" | "ready" | "sample";

type NotificationContextValue = {
  notifications: AppNotification[];
  status: NotificationStatus;
  unreadCount: number;
  toast: AppNotification | null;
  addNotification: (message: string, type: NotificationType) => void;
  markAsRead: (id: string) => void;
  markAllAsRead: () => void;
  dismissToast: () => void;
};

const NotificationContext = createContext<NotificationContextValue | null>(null);

const TOAST_DURATION_MS = 4000;

export function NotificationProvider({ children }: { children: ReactNode }) {
  const { session, refresh } = useSession();
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [status, setStatus] = useState<NotificationStatus>("loading");
  const [unreadCount, setUnreadCount] = useState(session.unreadCount);
  const [toast, setToast] = useState<AppNotification | null>(null);
  const seededCount = useRef(session.unreadCount);

  // The snapshot rebuilt on the server carries a newer count, so adopt it.
  useEffect(() => {
    if (seededCount.current === session.unreadCount) return;
    seededCount.current = session.unreadCount;
    setUnreadCount(session.unreadCount);
  }, [session.unreadCount]);

  // Load the signed-in user's notifications from the API. If that fails (for example,
  // not logged in yet), fall back to the sample data so the screen still works.
  useEffect(() => {
    let cancelled = false;
    apiGet<ApiNotification[]>("/api/me/notifications").then((data) => {
      if (cancelled) return;
      if (data) {
        const rows = data.map(toNotification);
        setNotifications(rows);
        setUnreadCount(rows.filter((n) => !n.read).length);
        setStatus("ready");
      } else {
        setNotifications(mockNotifications);
        setStatus("sample");
      }
    });
    return () => {
      cancelled = true;
    };
  }, []);

  // Hide the toast automatically a few seconds after it appears.
  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), TOAST_DURATION_MS);
    return () => clearTimeout(timer);
  }, [toast]);

  const addNotification = useCallback(
    (message: string, type: NotificationType) => {
      const created: AppNotification = {
        id: crypto.randomUUID(),
        message,
        type,
        read: false,
        timestamp: new Date().toISOString(),
      };
      // Newest first, so lists can render in the stored order.
      setNotifications((prev) => [created, ...prev]);
      setUnreadCount((prev) => prev + 1);
      setToast(created);
    },
    []
  );

  const markAsRead = useCallback(
    (id: string) => {
      void apiSend(`/api/me/notifications/${id}`, "PATCH", { isRead: true });
      const target = notifications.find((n) => n.id === id);
      setNotifications((prev) =>
        prev.map((n) => (n.id === id ? { ...n, read: true } : n))
      );
      if (target && !target.read) setUnreadCount((count) => Math.max(0, count - 1));
      void refresh();
    },
    [notifications, refresh]
  );

  const markAllAsRead = useCallback(() => {
    void apiSend("/api/me/notifications/read-all", "POST");
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
    setUnreadCount(0);
    void refresh();
  }, [refresh]);

  const dismissToast = useCallback(() => setToast(null), []);

  const value = useMemo(
    () => ({
      notifications,
      status,
      unreadCount,
      toast,
      addNotification,
      markAsRead,
      markAllAsRead,
      dismissToast,
    }),
    [notifications, status, unreadCount, toast, addNotification, markAsRead, markAllAsRead, dismissToast]
  );

  return (
    <NotificationContext.Provider value={value}>
      {children}
    </NotificationContext.Provider>
  );
}

export function useNotifications(): NotificationContextValue {
  const context = useContext(NotificationContext);
  if (!context) {
    throw new Error("useNotifications must be used inside a NotificationProvider");
  }
  return context;
}
