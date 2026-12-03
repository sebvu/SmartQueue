"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { useSession } from "@/app/ui/SessionProvider";
import { useLiveRefresh } from "@/app/ui/useLiveRefresh";
import { apiRequest, apiSend } from "@/app/lib/api";
import { apiErrorMessage } from "@/app/ui/apiError";
import { toNotification, type ApiNotification } from "@/app/lib/apiMappers";
import type { AppNotification } from "@/app/lib/types";

type NotificationType = AppNotification["type"];

export type NotificationStatus = "loading" | "ready" | "signed-out" | "error";

type NotificationContextValue = {
  notifications: AppNotification[];
  unreadCount: number;
  toast: AppNotification | null;
  status: NotificationStatus;
  errorMessage: string | null;
  refresh: () => void;
  addNotification: (message: string, type: NotificationType) => void;
  markAsRead: (id: string) => void;
  markAllAsRead: () => void;
  dismissToast: () => void;
};

const NotificationContext = createContext<NotificationContextValue | null>(null);

const TOAST_DURATION_MS = 4000;

// Mirrors the signed-in account's notifications from /api/me/notifications.
// The provider is keyed by the session identity in SessionBoundary, so a logout
// or account switch mounts a fresh store with no borrowed notification state.
export function NotificationProvider({ children }: { children: ReactNode }) {
  const { user, loading: sessionLoading, sessionVersion } = useSession();
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [status, setStatus] = useState<NotificationStatus>("loading");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [toast, setToast] = useState<AppNotification | null>(null);

  const refresh = useCallback(() => {
    setReloadKey((key) => key + 1);
  }, []);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      // Wait for the session check so a signed-in reload does not flash the
      // signed-out state before the account is known.
      if (sessionLoading) {
        setStatus("loading");
        return;
      }

      if (!user) {
        setNotifications([]);
        setToast(null);
        setErrorMessage(null);
        setStatus("signed-out");
        return;
      }

      // Keep the current list on a background poll instead of flashing the
      // skeleton every interval; only the first load shows a loading state.
      setStatus((current) =>
        current === "ready" || current === "error" ? current : "loading"
      );
      setErrorMessage(null);

      const result = await apiRequest<ApiNotification[]>(
        "/api/me/notifications",
        "GET"
      );

      if (cancelled) return;

      if (result.status === 401) {
        setNotifications([]);
        setStatus("signed-out");
        return;
      }

      if (!result.ok) {
        setNotifications([]);
        setStatus("error");
        setErrorMessage(
          apiErrorMessage(result, "Could not load your notifications."),
        );
        return;
      }

      setNotifications((result.data ?? []).map(toNotification));
      setStatus("ready");
    }

    void load();

    return () => {
      cancelled = true;
    };
  }, [user, sessionLoading, sessionVersion, reloadKey]);

  // Poll in the background (and on tab return) so new queue updates reach the
  // bell and lists without a manual refresh. Signed-out visitors do not poll.
  useLiveRefresh(refresh, Boolean(user) && !sessionLoading);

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
    },
    []
  );

  const markAsRead = useCallback((id: string) => {
    void apiSend(`/api/me/notifications/${id}`, "PATCH", { isRead: true });
    setNotifications((prev) =>
      prev.map((n) => (n.id === id ? { ...n, read: true } : n))
    );
  }, []);

  const markAllAsRead = useCallback(() => {
    void apiSend("/api/me/notifications/read-all", "POST");
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
  }, []);

  const dismissToast = useCallback(() => setToast(null), []);

  const unreadCount = useMemo(
    () => notifications.filter((n) => !n.read).length,
    [notifications]
  );

  const value = useMemo(
    () => ({
      notifications,
      unreadCount,
      toast,
      status,
      errorMessage,
      refresh,
      addNotification,
      markAsRead,
      markAllAsRead,
      dismissToast,
    }),
    [
      notifications,
      unreadCount,
      toast,
      status,
      errorMessage,
      refresh,
      addNotification,
      markAsRead,
      markAllAsRead,
      dismissToast,
    ]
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
    throw new Error(
      "useNotifications must be used inside a NotificationProvider"
    );
  }
  return context;
}