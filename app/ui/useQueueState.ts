"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { apiRequest } from "@/app/lib/api";
import { useQueue } from "@/app/lib/QueueContext";
import type { ApiHistoryItem } from "@/app/lib/apiMappers";
import { useNotifications } from "@/app/ui/NotificationProvider";
import { useSession } from "@/app/ui/SessionProvider";
import type { QueueEntry, Service } from "@/app/lib/types";

// `app/lib/QueueContext.tsx` is READ-ONLY and only exposes one `error` string,
// so it cannot tell a 401 apart from "not in any queue". This hook derives a
// real state from the session plus the queue store instead of changing it.
//
// The global fetch interceptor in `SessionProvider` already clears the session
// on any 401, so a signed-out user wins over the queue error and an expired
// session never renders as a broken queue screen.

// `/api/me/entries` stops returning an entry as soon as it becomes COMPLETED,
// so a served user would otherwise drop straight to "not in a queue". Keep a
// short, dismissible confirmation instead and check `/api/me/history` to make
// sure the visit really ended as served (not as left or removed).
const SERVED_CONFIRMATION_MS = 5 * 60 * 1000;

type ServedConfirmation = {
  userId: string;
  serviceName: string | null;
  servedAt: string;
};

export type QueueState =
  | { status: "loading" }
  | { status: "signed-out" }
  | { status: "not-in-queue" }
  | { status: "served"; serviceName: string | null; servedAt: string }
  | { status: "error"; message: string }
  | { status: "in-queue"; entry: QueueEntry; serviceName: string | null };

export function useQueueState() {
  const {
    queueEntry,
    serviceName,
    error,
    loading,
    joinQueue,
    leaveQueue,
    refreshQueue,
  } = useQueue();
  const { user, loading: sessionLoading } = useSession();
  const { notifications } = useNotifications();

  const [served, setServed] = useState<ServedConfirmation | null>(null);
  const lastEntryRef = useRef<QueueEntry | null>(null);
  const leavingRef = useRef(false);
  const initialCheckRef = useRef(false);
  const dismissedRef = useRef(false);

  // `QueueContext` stores whatever the join/leave mutation returned and never
  // reconciles it. After an action, re-read the server so the screen reflects
  // the real entry instead of an optimistic or stale payload.
  const joinAndRefresh = useCallback(
    async (service: Service) => {
      const joined = await joinQueue(service);

      if (joined) {
        // A new visit gets its own confirmation when it ends.
        dismissedRef.current = false;
        setServed(null);
        await refreshQueue();
      }

      return joined;
    },
    [joinQueue, refreshQueue]
  );

  const leaveAndRefresh = useCallback(async () => {
    // Leaving produces a "left" history item, not a served one.
    leavingRef.current = true;
    setServed(null);
    await leaveQueue();
    // The context drops the entry on success and on 404, but re-fetching also
    // covers a failed leave and any server-side queue change.
    await refreshQueue();
  }, [leaveQueue, refreshQueue]);

  // A status-change notification is produced when the queue admin serves the
  // next person. Refresh as soon as a new one arrives instead of waiting for
  // the next poll, so a served entry does not linger on "almost ready".
  const lastStatusNotificationId = useRef<string | null>(null);

  useEffect(() => {
    const latest = notifications.find(
      (notification) => notification.type === "status_change"
    );

    if (!latest) return;

    if (lastStatusNotificationId.current === null) {
      lastStatusNotificationId.current = latest.id;
      return;
    }

    if (latest.id !== lastStatusNotificationId.current) {
      lastStatusNotificationId.current = latest.id;
      void refreshQueue();
    }
  }, [notifications, refreshQueue]);

  // Confirm a served visit against history, so a removed entry or a manual
  // leave does not get the "served" message.
  const showServed = useCallback(
    (item: ApiHistoryItem) => {
      if (!user || dismissedRef.current) return;

      setServed({
        userId: user.userId,
        serviceName: item.queue?.name ?? null,
        servedAt: item.entry.endedAt ?? new Date().toISOString(),
      });
    },
    [user]
  );

  useEffect(() => {
    if (!user) {
      lastEntryRef.current = null;
      initialCheckRef.current = false;
      dismissedRef.current = false;
      return;
    }

    if (queueEntry) {
      lastEntryRef.current = queueEntry;
      dismissedRef.current = false;
      return;
    }

    // Wait for the first entry fetch before treating an empty result as real.
    if (loading || sessionLoading) return;

    if (leavingRef.current) {
      leavingRef.current = false;
      lastEntryRef.current = null;
      // The latest history item is the "left" visit, so the served check below
      // would (correctly) find nothing to confirm.
      return;
    }

    const previous = lastEntryRef.current;

    if (previous) {
      lastEntryRef.current = null;

      let cancelled = false;

      async function confirmServed() {
        const result = await apiRequest<ApiHistoryItem[]>(
          "/api/me/history",
          "GET"
        );

        if (cancelled || !result.ok) return;

        const match = (result.data ?? []).find(
          (item) => item.entry.entryId === previous?.id
        );

        if (match?.outcome === "served") {
          showServed(match);
        } else {
          setServed(null);
        }
      }

      void confirmServed();

      return () => {
        cancelled = true;
      };
    }

    // A reload while the confirmation is still fresh restores it from history.
    if (initialCheckRef.current) return;
    initialCheckRef.current = true;

    let cancelled = false;
    let completedCheck = false;

    async function restoreServed() {
      const result = await apiRequest<ApiHistoryItem[]>(
        "/api/me/history",
        "GET"
      );

      if (cancelled || !result.ok) return;

      completedCheck = true;

      const latest = (result.data ?? [])[0];
      const endedAt = latest?.entry.endedAt;

      if (!latest || latest.outcome !== "served" || !endedAt) {
        setServed(null);
        return;
      }

      if (Date.now() - new Date(endedAt).getTime() > SERVED_CONFIRMATION_MS) {
        setServed(null);
        return;
      }

      showServed(latest);
    }

    void restoreServed();

    return () => {
      cancelled = true;
      // A canceled check (for example a poll that flipped `loading`) should be
      // allowed to try again once the entries request settles.
      if (!completedCheck) initialCheckRef.current = false;
    };
  }, [queueEntry, loading, sessionLoading, user, showServed]);

  // Hide the confirmation after its window, but let the user dismiss it sooner.
  useEffect(() => {
    if (!served) return;

    const remaining =
      new Date(served.servedAt).getTime() + SERVED_CONFIRMATION_MS - Date.now();

    const timer = setTimeout(() => setServed(null), Math.max(remaining, 0));
    return () => clearTimeout(timer);
  }, [served]);

  const dismissServed = useCallback(() => {
    dismissedRef.current = true;
    setServed(null);
  }, []);

  const activeServed =
    user && served?.userId === user.userId ? served : null;

  let state: QueueState;

  if (sessionLoading) {
    state = { status: "loading" };
  } else if (!user) {
    state = { status: "signed-out" };
  } else if (queueEntry) {
    state = { status: "in-queue", entry: queueEntry, serviceName };
  } else if (loading) {
    state = { status: "loading" };
  } else if (activeServed) {
    state = {
      status: "served",
      serviceName: activeServed.serviceName,
      servedAt: activeServed.servedAt,
    };
  } else if (error) {
    state = { status: "error", message: error };
  } else {
    state = { status: "not-in-queue" };
  }

  return {
    state,
    // Raw message so action errors (join/leave) can surface without turning a
    // still-present entry into a full-page error state.
    error,
    // A refresh with an entry already on screen should not replace the card.
    refreshing: loading && !!queueEntry,
    joinQueue: joinAndRefresh,
    leaveQueue: leaveAndRefresh,
    refreshQueue,
    dismissServed,
  };
}
