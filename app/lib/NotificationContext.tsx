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
  markAsRead: (id: string) => Promise<void>;
  markAllAsRead: () => Promise<void>;
  dismissToast: () => void;
};

const NotificationContext = createContext<NotificationContextValue | null>(null);

const TOAST_DURATION_MS = 4000;

export function NotificationProvider({ children }: { children: ReactNode }) {
  const { session, refresh } = useSession();
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [status, setStatus] = useState<NotificationStatus>("loading");
  const [toast, setToast] = useState<AppNotification | null>(null);
  const loadSeq = useRef(0);
  const loaded = useRef(false);

  // Load the rows. A newer load cancels an older one. The first failure falls back to
  // sample data; once real rows exist, a later failure keeps them on screen.
  const loadNotifications = useCallback(async () => {
    const id = ++loadSeq.current;
    const data = await apiGet<ApiNotification[]>("/api/me/notifications");
    if (id !== loadSeq.current) return;

    if (data) {
      setNotifications(data.map(toNotification));
      setStatus("ready");
      loaded.current = true;
    } else if (!loaded.current) {
      setNotifications(mockNotifications);
      setStatus("sample");
    }
  }, []);

  // Load on mount and whenever the window regains focus.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- initial fetch
    void loadNotifications();

    const onFocus = () => void loadNotifications();
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, [loadNotifications]);

  // An assistant action can mark everything read, so reload the rows when one finishes.
  useEffect(() => {
    const onAssistantDataChanged = () => void loadNotifications();
    window.addEventListener("sq:assistant-data-changed", onAssistantDataChanged);
    return () =>
      window.removeEventListener("sq:assistant-data-changed", onAssistantDataChanged);
  }, [loadNotifications]);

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
      setToast(created);
      void refresh();
    },
    [refresh]
  );

  const markAsRead = useCallback(
    async (id: string) => {
      setNotifications((prev) =>
        prev.map((n) => (n.id === id ? { ...n, read: true } : n))
      );
      await apiSend(`/api/me/notifications/${id}`, "PATCH", { isRead: true });
      await refresh();
      await loadNotifications();
    },
    [refresh, loadNotifications]
  );

  const markAllAsRead = useCallback(async () => {
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
    await apiSend("/api/me/notifications/read-all", "POST");
    await refresh();
    await loadNotifications();
  }, [refresh, loadNotifications]);

  const dismissToast = useCallback(() => setToast(null), []);

  const value = useMemo(
    () => ({
      notifications,
      status,
      unreadCount: session.unreadCount,
      toast,
      addNotification,
      markAsRead,
      markAllAsRead,
      dismissToast,
    }),
    [notifications, status, session.unreadCount, toast, addNotification, markAsRead, markAllAsRead, dismissToast]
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