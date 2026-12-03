"use client";

import { useQueue } from "@/app/lib/QueueContext";
import { useSession } from "@/app/ui/SessionProvider";
import type { QueueEntry } from "@/app/lib/types";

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
    joinQueue,
    leaveQueue,
    refreshQueue,
  };
}