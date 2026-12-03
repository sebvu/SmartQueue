import type { HistoryItem, QueueStatus } from "@/app/lib/types";

type QueueStatusCopy = {
  label: string;
  hint: string;
};

// Single source of truth for queue status and history outcome copy/badges.
// Keep the wording and badge semantics consistent across the dashboard,
// queue-status, and history screens.
export const QUEUE_STATUS_COPY: Record<QueueStatus, QueueStatusCopy> = {
  waiting: {
    label: "Waiting",
    hint: "You're in line. We'll let you know when you're close.",
  },
  almost_ready: {
    label: "Almost ready",
    hint: "You're almost up. Head to the service area.",
  },
  served: {
    label: "Served",
    hint: "You've been served. Thanks for waiting.",
  },
};

const QUEUE_STATUS_BADGE: Record<QueueStatus, string> = {
  waiting: "badge--neutral",
  almost_ready: "badge--warning",
  served: "badge--success",
};

export function queueStatusBadge(status: QueueStatus): string {
  return `badge ${QUEUE_STATUS_BADGE[status]}`;
}

export const HISTORY_OUTCOME_COPY: Record<HistoryItem["outcome"], string> = {
  served: "Served",
  left: "Left the queue",
  removed: "Removed by staff",
};

const HISTORY_OUTCOME_BADGE: Record<HistoryItem["outcome"], string> = {
  served: "badge--success",
  left: "badge--warning",
  removed: "badge--error",
};

export function historyOutcomeBadge(outcome: HistoryItem["outcome"]): string {
  return `badge ${HISTORY_OUTCOME_BADGE[outcome]}`;
}