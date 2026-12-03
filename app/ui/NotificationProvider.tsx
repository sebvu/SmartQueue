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
import { useSession } from "@/app/ui/SessionProvider";
import { useLiveRefresh } from "@/app/ui/useLiveRefresh";
import { apiRequest } from "@/app/lib/api";
import { apiErrorMessage } from "@/app/ui/apiError";
import { toNotification, type ApiNotification } from "@/app/lib/apiMappers";
import type { AppNotification } from "@/app/lib/types";

type NotificationType = AppNotification["type"];

export type NotificationStatus = "loading" | "ready" | "signed-out" | "error";

// Only one read mutation runs at a time so the list cannot be reconciled by two
// responses out of order.
type NotificationMutation = { kind: "one"; id: string } | { kind: "all" };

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
  pendingMutation: NotificationMutation | null;
  mutationError: string | null;
  retryMutation: () => void;
  dismissMutationError: () => void;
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
  const [pendingMutation, setPendingMutation] =
    useState<NotificationMutation | null>(null);
  const [mutationError, setMutationError] = useState<string | null>(null);
  const pendingMutationRef = useRef<NotificationMutation | null>(null);
  const lastFailedMutationRef = useRef<NotificationMutation | null>(null);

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
        setMutationError(null);
        lastFailedMutationRef.current = null;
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
      setMutationError(null);
      lastFailedMutationRef.current = null;
      setStatus("ready");
    }

    void load();

    return () => {
      cancelled = true;
    };
  }, [user, sessionLoading, sessionVersion, reloadKey]);

  // Poll in the background (and on tab return) so new queue updates reach the
  // bell and lists without a manual refresh. Signed-out visitors do not poll.
  useLiveRefresh(refresh, Boolean(user) && !sessionLoading && !pendingMutation);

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

  const runMutation = useCallback(async (mutation: NotificationMutation) => {
    if (pendingMutationRef.current) return;

    pendingMutationRef.current = mutation;
    setPendingMutation(mutation);
    setMutationError(null);

    // Snapshot the read flags before the optimistic update so a failed request
    // can put the exact previous state back instead of leaving unread items
    // looking read.
    const previousRead = new Map(
      notifications.map((n) => [n.id, n.read] as const)
    );

    // Keep the badge responsive, then reconcile from the response. The banner
    // offers a retry, and a later successful refresh clears any stale state.
    setNotifications((prev) =>
      mutation.kind === "one"
        ? prev.map((n) => (n.id === mutation.id ? { ...n, read: true } : n))
        : prev.map((n) => ({ ...n, read: true }))
    );

    const result =
      mutation.kind === "one"
        ? await apiRequest(
            `/api/me/notifications/${encodeURIComponent(mutation.id)}`,
            "PATCH",
            { isRead: true }
          )
        : await apiRequest("/api/me/notifications/read-all", "POST");

    if (!result.ok) {
      // Roll back only the flags this mutation changed. Notifications that
      // arrived while the request was in flight are left untouched.
      setNotifications((prev) =>
        prev.map((n) => {
          const wasRead = previousRead.get(n.id);
          return wasRead === undefined || wasRead === n.read
            ? n
            : { ...n, read: wasRead };
        })
      );
      lastFailedMutationRef.current = mutation;
      setMutationError(
        apiErrorMessage(
          result,
          mutation.kind === "one"
            ? "Could not mark the notification as read. Your list was restored."
            : "Could not mark all notifications as read. Your list was restored.",
          {
            404: "That notification no longer exists.",
            409: "The notification changed. Refresh and try again.",
          }
        )
      );
    } else {
      lastFailedMutationRef.current = null;
      // Reconcile the list and the bell badge from the server after a
      // successful mutation, so other tabs/clients or newly arrived
      // notifications cannot leave the badge out of date.
      refresh();
    }

    pendingMutationRef.current = null;
    setPendingMutation(null);
  }, [notifications, refresh]);

  const markAsRead = useCallback(
    (id: string) => {
      void runMutation({ kind: "one", id });
    },
    [runMutation]
  );

  const markAllAsRead = useCallback(() => {
    void runMutation({ kind: "all" });
  }, [runMutation]);

  const retryMutation = useCallback(() => {
    const lastFailed = lastFailedMutationRef.current;
    if (lastFailed) void runMutation(lastFailed);
  }, [runMutation]);

  const dismissMutationError = useCallback(() => {
    lastFailedMutationRef.current = null;
    setMutationError(null);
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
      pendingMutation,
      mutationError,
      retryMutation,
      dismissMutationError,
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
      pendingMutation,
      mutationError,
      retryMutation,
      dismissMutationError,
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