"use client";

import { useCallback, useEffect, useRef } from "react";
import { useQueue } from "@/app/lib/QueueContext";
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

export type QueueState =
  | { status: "loading" }
  | { status: "signed-out" }
  | { status: "not-in-queue" }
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

  // `QueueContext` stores whatever the join/leave mutation returned and never
  // reconciles it. After an action, re-read the server so the screen reflects
  // the real entry instead of an optimistic or stale payload.
  const joinAndRefresh = useCallback(
    async (service: Service) => {
      const joined = await joinQueue(service);

      if (joined) {
        await refreshQueue();
      }

      return joined;
    },
    [joinQueue, refreshQueue]
  );

  const leaveAndRefresh = useCallback(async () => {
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

  let state: QueueState;

  if (sessionLoading) {
    state = { status: "loading" };
  } else if (!user) {
    state = { status: "signed-out" };
  } else if (queueEntry) {
    state = { status: "in-queue", entry: queueEntry, serviceName };
  } else if (loading) {
    state = { status: "loading" };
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
  };
}