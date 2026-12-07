import { estimateWaitMinutes, getPosition, isAlmostReady } from "./queueLogic";
import * as repo from "./repo";
import type { EntryStatus, Queue, QueueEntry } from "./types";

// The signed-in user's own queue entries: where they are now, and what already ended.

const HISTORY_STATUSES: EntryStatus[] = ["COMPLETED", "CANCELLED", "REMOVED"];
export const CURRENT_STATUSES: EntryStatus[] = [
  "PENDING_APPROVAL",
  "WAITLISTED",
  "WAITING",
  "FIRST_IN_LINE",
  "SERVING",
  "VERIFIED",
];

export type QueueSummary = Pick<Queue, "queueId" | "name" | "expectedDurationMinutes" | "isOpen" | "isActive">;

export type MyEntry = {
  entry: QueueEntry;
  queue: QueueSummary | null;
  position: number | null; // 1 = next up. null if not in the waiting line (for example SERVING)
  almostReady: boolean;
  estimatedWaitMinutes: number | null;
};

function summarize(queue: Queue | null | undefined): QueueSummary | null {
  if (!queue) return null;
  const { queueId, name, expectedDurationMinutes, isOpen, isActive } = queue;
  return { queueId, name, expectedDurationMinutes, isOpen, isActive };
}

function forUser(userId: string, statuses: EntryStatus[]): Promise<QueueEntry[]> {
  return repo.listEntriesByUser(userId, statuses);
}

// One entry with its queue summary, position, and wait estimate.
export async function toMyEntry(entry: QueueEntry): Promise<MyEntry> {
  const queue = await repo.findQueue(entry.queueId);
  return {
    entry,
    queue: summarize(queue),
    position: entry.status === "FIRST_IN_LINE" ? 1 : await getPosition(entry),
    almostReady: entry.status === "FIRST_IN_LINE" || (await isAlmostReady(entry)),
    estimatedWaitMinutes: queue ? await estimateWaitMinutes(entry, queue) : null,
  };
}

// Entries the user is still in, newest join first.
export async function getMyCurrentEntries(userId: string): Promise<MyEntry[]> {
  const entries = (await forUser(userId, CURRENT_STATUSES)).sort((a, b) =>
    b.joinedAt.localeCompare(a.joinedAt)
  );
  return Promise.all(entries.map(toMyEntry));
}

export type HistoryItem = {
  entry: QueueEntry;
  queue: QueueSummary | null;
  outcome: "served" | "left" | "removed";
};

const OUTCOME = { COMPLETED: "served", CANCELLED: "left", REMOVED: "removed" } as const;

// Finished entries, most recently ended first.
export async function getMyHistory(userId: string): Promise<HistoryItem[]> {
  const key = (e: QueueEntry) => e.endedAt ?? e.joinedAt;
  const entries = (await forUser(userId, HISTORY_STATUSES)).sort((a, b) => key(b).localeCompare(key(a)));
  const items = await Promise.all(
    entries.map(async (entry) => ({
      entry,
      queue: summarize(await repo.findQueue(entry.queueId)),
      outcome: OUTCOME[entry.status as keyof typeof OUTCOME],
    }))
  );
  // Visits to a deleted queue (or a queue of a deleted organization) are no longer shown.
  return items.filter((item) => item.queue !== null);
}