import { ApiError } from "./http";
import { addNotification } from "./notificationService";
import { CURRENT_STATUSES, toMyEntry, type MyEntry } from "./myEntriesService";
import { countActiveEntries } from "./queueLogic";
import * as repo from "./repo";
import { generateId } from "./store";
import type { Queue, QueueEntry } from "./types";

// What a signed-in user can do with queues: browse them, join one, and leave one.

export type QueueListItem = Queue & {
  queueLength: number; // people waiting or being served
  estimatedWaitMinutes: number; // for someone who joins now
  isFull: boolean;
};

export type QueueDetail = QueueListItem & { myEntry: MyEntry | null };

async function findActiveQueue(queueId: string): Promise<Queue> {
  const queue = await repo.findQueue(queueId);
  if (!queue || !queue.isActive) throw new ApiError(404, "NOT_FOUND", "Queue not found.");
  return queue;
}

export async function withStats(queue: Queue): Promise<QueueListItem> {
  const waiting = await repo.countEntries(queue.queueId, ["WAITING"]);
  const serving = (await repo.countEntries(queue.queueId, ["SERVING"])) > 0;
  const queueLength = await countActiveEntries(queue.queueId);
  return {
    ...queue,
    queueLength,
    estimatedWaitMinutes: (waiting + (serving ? 1 : 0)) * queue.expectedDurationMinutes,
    isFull: queueLength >= queue.maxCapacity,
  };
}

async function myActiveEntry(userId: string, queueId: string): Promise<QueueEntry | undefined> {
  return (await repo.findActiveEntry(userId, queueId, CURRENT_STATUSES)) ?? undefined;
}

// Deactivated queues are hidden. Closed queues are still listed (isOpen = false).
export async function listQueues(): Promise<QueueListItem[]> {
  return Promise.all((await repo.listQueues({ activeOnly: true })).map(withStats));
}

export async function getQueueDetail(userId: string, queueId: string): Promise<QueueDetail> {
  const queue = await findActiveQueue(queueId);
  const mine = await myActiveEntry(userId, queueId);
  return { ...(await withStats(queue)), myEntry: mine ? await toMyEntry(mine) : null };
}

export async function joinQueue(userId: string, queueId: string): Promise<MyEntry> {
  const queue = await findActiveQueue(queueId);
  if (!queue.isOpen) throw new ApiError(409, "QUEUE_CLOSED", "This queue is closed right now.");
  if (await myActiveEntry(userId, queueId)) {
    throw new ApiError(409, "ALREADY_IN_QUEUE", "You are already in this queue.");
  }
  if ((await countActiveEntries(queueId)) >= queue.maxCapacity) {
    throw new ApiError(409, "QUEUE_FULL", "This queue is full.");
  }
  const entry: QueueEntry = {
    entryId: generateId(),
    userId,
    queueId,
    joinedAt: new Date().toISOString(),
    endedAt: null,
    // Queues that need approval hold new people until staff approve them.
    status: queue.requiresApproval ? "PENDING_APPROVAL" : "WAITING",
    roleIds: [], // only staff can assign roles, so a person cannot pick their own priority
  };
  await repo.insertEntry(entry);
  const result = await toMyEntry(entry);
  if (queue.requiresApproval) {
    await addNotification(userId, entry.entryId, "QUEUE_UPDATE", `You asked to join ${queue.name}. Staff will approve your request soon.`);
    return result;
  }
  await addNotification(userId, entry.entryId, "QUEUE_UPDATE", `You joined the ${queue.name} queue`);
  await addNotification(userId, entry.entryId, "QUEUE_UPDATE", `Your position is ${result.position} in ${queue.name}`);
  return result;
}

export async function leaveQueue(userId: string, queueId: string): Promise<QueueEntry> {
  const entry = await myActiveEntry(userId, queueId);
  if (!entry) throw new ApiError(404, "NOT_FOUND", "You are not in this queue.");
  if (entry.status === "SERVING") {
    throw new ApiError(409, "CONFLICT", "You are being served right now, so you cannot leave.");
  }
  const left = (await repo.setEntryStatus(entry.entryId, "CANCELLED", new Date().toISOString()))!;
  const queue = await repo.findQueue(queueId);
  await addNotification(userId, entry.entryId, "QUEUE_UPDATE", `You left the ${queue?.name ?? "queue"} queue`);
  return left;
}