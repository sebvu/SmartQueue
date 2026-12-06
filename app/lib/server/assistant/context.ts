import {
  REPORT_TYPES,
  type AssistantContextScreen,
  type AssistantEntryCard,
  type AssistantReportType,
} from "@/app/lib/assistantTypes";
import { getAdminQueueIds, getOwnedOrgIds, getQueueRole } from "../access";
import { LIMITS } from "../config";
import { getMyCurrentEntries, getMyHistory, type MyEntry } from "../myEntriesService";
import { listNotifications } from "../notificationService";
import { getMyProfile } from "../profileService";
import { listQueues, withStats, type QueueListItem } from "../queueUserService";
import * as repo from "../repo";
import { reportableQueues } from "../reportService";
import type { User } from "../types";

// Everything the model may say, rebuilt from the database for this request. The client sends
// only a screen id and an optional queue id; ids stay on the server except queue ids in cards.

export type AssistantContext = {
  screen: AssistantContextScreen;
  now: string;
  user: { name: string; role: "USER" | "ADMIN"; provider: string; canManage: boolean; hasPhone: boolean };
  entry: AssistantEntryCard | null;
  activeEntries: AssistantEntryCard[];
  openQueues: {
    index: number;
    queueId: string;
    name: string;
    description: string;
    waitMinutes: number;
    length: number;
    isOpen: boolean;
    isFull: boolean;
  }[];
  notifications: { index: number; message: string; type: string; read: boolean; createdAt: string }[];
  unreadCount: number;
  history: { queueName: string; outcome: string; endedAt: string }[];
  approvals: {
    index: number;
    entryId: string;
    queueId: string;
    personName: string;
    queueName: string;
    joinedAt: string;
  }[];
  canManage: boolean;
  canReport: boolean;
  reportTypes: AssistantReportType[];
};

function clamp(text: string, max: number): string {
  return text.length > max ? text.slice(0, max) : text;
}

function card(entry: MyEntry): AssistantEntryCard {
  return {
    queueId: entry.queue?.queueId ?? entry.entry.queueId,
    queueName: clamp(entry.queue?.name ?? "Queue", LIMITS.assistantQueueNameMax),
    status: entry.entry.status,
    position: entry.position,
    waitMinutes: entry.estimatedWaitMinutes,
    almostReady: entry.almostReady,
  };
}

async function queueContext(userId: string, highlighted: string | undefined) {
  const entries = await getMyCurrentEntries(userId);
  const primary = entries.find((entry) => entry.queue?.queueId === highlighted) ?? entries[0] ?? null;

  const active = await listQueues();
  const byId = new Map(active.map((queue) => [queue.queueId, queue]));
  const ownIds = [...new Set(entries.map((entry) => entry.queue?.queueId).filter((id): id is string => !!id))];

  const own: QueueListItem[] = [];
  for (const queueId of ownIds) {
    const queue = byId.get(queueId);
    if (queue) {
      own.push(queue);
      continue;
    }
    const inactive = await repo.findQueue(queueId);
    if (inactive) own.push(await withStats(inactive));
  }

  const rest = active
    .filter((queue) => !ownIds.includes(queue.queueId))
    .sort(
      (a, b) =>
        Number(b.isOpen) - Number(a.isOpen) || a.estimatedWaitMinutes - b.estimatedWaitMinutes
    );

  return {
    entries,
    primary,
    queues: [...own, ...rest].slice(0, LIMITS.assistantQueueContextMax),
  };
}

async function approvals(userId: string, canManage: boolean, ownedOrgIds: string[], adminQueueIds: string[]) {
  if (!canManage) return [];

  // Inactive queues are included on purpose: they can still hold PENDING approvals to clear.
  const managed = (await repo.listQueues()).filter(
    (queue) => ownedOrgIds.includes(queue.orgId) || adminQueueIds.includes(queue.queueId)
  );
  const allowed: { queueId: string; queueName: string }[] = [];
  for (const queue of managed) {
    const role = await getQueueRole(userId, queue.queueId);
    const permission = role === "ADMIN" ? await repo.findAdminPermission(userId, queue.queueId) : null;
    if (role === "OWNER" || (role === "ADMIN" && permission?.canApproveEntries)) {
      allowed.push({ queueId: queue.queueId, queueName: queue.name });
    }
  }

  const items = [];
  for (const queue of allowed) {
    for (const entry of await repo.listEntriesByQueue(queue.queueId, ["PENDING_APPROVAL"])) {
      if (items.length >= LIMITS.assistantApprovalMax) break;
      const person = await repo.findUserById(entry.userId);
      items.push({
        index: items.length,
        entryId: entry.entryId,
        queueId: queue.queueId,
        personName: clamp(person?.name ?? "Someone", LIMITS.nameMax),
        queueName: clamp(queue.queueName, LIMITS.assistantQueueNameMax),
        joinedAt: entry.joinedAt,
      });
    }
    if (items.length >= LIMITS.assistantApprovalMax) break;
  }
  return items;
}

export async function buildAssistantContext(
  user: User,
  screen: AssistantContextScreen,
  queueId?: string
): Promise<AssistantContext> {
  const [ownedOrgIds, adminQueueIds, notifications, history, profile, reportable] = await Promise.all([
    getOwnedOrgIds(user.userId),
    getAdminQueueIds(user.userId),
    listNotifications(user.userId),
    getMyHistory(user.userId),
    getMyProfile(user.userId),
    reportableQueues(user),
  ]);

  const highlighted = queueId && (await repo.findQueue(queueId))?.isActive ? queueId : undefined;
  const queueData = await queueContext(user.userId, highlighted);
  const canManage = ownedOrgIds.length > 0 || adminQueueIds.length > 0;

  return {
    screen,
    now: new Date().toISOString(),
    user: {
      name: clamp(user.name, LIMITS.nameMax),
      role: user.role,
      provider: clamp(user.authProvider, LIMITS.assistantShortTextMax),
      canManage,
      hasPhone: !!profile.phone,
    },
    entry: queueData.primary ? card(queueData.primary) : null,
    activeEntries: queueData.entries.map(card),
    canManage,
    openQueues: queueData.queues.map((queue, index) => ({
      index,
      queueId: queue.queueId,
      // Names are capped at 100 by the schema, so this only bites if that ceiling grows.
      name: clamp(queue.name, LIMITS.assistantQueueNameMax),
      description: clamp(queue.description, LIMITS.assistantDescriptionMax),
      waitMinutes: queue.estimatedWaitMinutes,
      length: queue.queueLength,
      isOpen: queue.isOpen,
      isFull: queue.isFull,
    })),
    notifications: [...notifications]
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .slice(0, LIMITS.assistantNotifyContextMax)
      .map((notification, index) => ({
        index,
        message: clamp(notification.message, LIMITS.assistantQueueNameMax),
        type: clamp(notification.type, LIMITS.assistantShortTextMax),
        read: notification.isRead,
        createdAt: notification.createdAt,
      })),
    unreadCount: await repo.countUnreadNotifications(user.userId),
    history: [...history]
      .sort((a, b) =>
        (b.entry.endedAt ?? b.entry.joinedAt).localeCompare(a.entry.endedAt ?? a.entry.joinedAt)
      )
      .slice(0, LIMITS.assistantHistoryContextMax)
      .map((item) => ({
        queueName: clamp(item.queue?.name ?? "Queue", LIMITS.assistantQueueNameMax),
        outcome: clamp(item.outcome, LIMITS.assistantShortTextMax),
        endedAt: item.entry.endedAt ?? item.entry.joinedAt,
      })),
    approvals: await approvals(user.userId, canManage, ownedOrgIds, adminQueueIds),
    canReport: reportable.length > 0,
    reportTypes: reportable.length > 0 ? [...REPORT_TYPES] : [],
  };
}