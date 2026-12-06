import { ALMOST_READY_MAX_POSITION } from "./config";
import * as repo from "./repo";
import type { Queue, QueueEntry } from "./types";

// Shared queue rules.
// Order: highest role priorityWeight first, then earliest joinedAt.
// The ordering itself is done by the database (see WAITING_ORDER_SQL in db.ts).

// Statuses that count as "still in the queue" (the person has not finished or left).
export const ACTIVE_STATUSES = ["WAITING", "FIRST_IN_LINE", "SERVING"] as const;

export async function entryWeight(entry: QueueEntry): Promise<number> {
  const weights = await repo.getRoleWeights(entry.queueId);
  let weight = 0;
  for (const roleId of entry.roleIds) {
    const w = weights.get(roleId);
    if (w !== undefined && w > weight) weight = w;
  }
  return weight;
}

// WAITING entries for a queue, in the order they will be served.
export function getWaitingOrder(queueId: string): Promise<QueueEntry[]> {
  return repo.listWaitingOrdered(queueId);
}

// 1-based position among WAITING entries, or null if the entry is not waiting.
export async function getPosition(entry: QueueEntry): Promise<number | null> {
  const index = (await getWaitingOrder(entry.queueId)).findIndex((e) => e.entryId === entry.entryId);
  return index === -1 ? null : index + 1;
}

export async function isAlmostReady(entry: QueueEntry): Promise<boolean> {
  const position = await getPosition(entry);
  return position !== null && position <= ALMOST_READY_MAX_POSITION;
}

// Estimated minutes until this entry is served: everyone ahead, plus the current person, times the queue's duration.
export async function estimateWaitMinutes(entry: QueueEntry, queue: Queue): Promise<number | null> {
  const position = await getPosition(entry);
  if (position === null) return null;
  const serving = (await repo.countEntries(queue.queueId, ["SERVING"])) > 0;
  return (position - 1 + (serving ? 1 : 0)) * queue.expectedDurationMinutes;
}

// Entries that currently occupy a spot (counts toward maxCapacity).
export function countActiveEntries(queueId: string): Promise<number> {
  return repo.countEntries(queueId, ACTIVE_STATUSES);
}