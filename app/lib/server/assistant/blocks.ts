import type {
  AssistantBlock,
  AssistantReportType,
} from "@/app/lib/assistantTypes";
import type { ActionOutcome } from "./actions";
import type { AssistantContext } from "./context";
import type { ModelBlockKind } from "./modelTypes";

const REPORT_ITEMS: Record<AssistantReportType, { label: string; description: string }> = {
  summary: {
    label: "Usage summary",
    description:
      "Totals and averages across the selected queues: how many people joined, were served, and how long they waited.",
  },
  queues: {
    label: "Service and queue activity",
    description:
      "One row per queue with its service details, what is happening now, and how it has been used.",
  },
  users: {
    label: "Users and their participation",
    description: "One row per person who joined these queues, with their visit totals.",
  },
  history: {
    label: "Visit history",
    description: "One row per visit: who joined which service, when, and how it ended.",
  },
};

function block(kind: ModelBlockKind, context: AssistantContext): AssistantBlock {
  switch (kind) {
    case "status":
      return { kind: "status", entries: context.activeEntries };
    case "queues": {
      const queues = [...context.openQueues].sort(
        (a, b) =>
          Number(b.isOpen) - Number(a.isOpen) ||
          Number(a.isFull) - Number(b.isFull) ||
          a.waitMinutes - b.waitMinutes
      );
      return {
        kind: "queues",
        items: queues.map((queue) => ({
          queueId: queue.queueId,
          name: queue.name,
          description: queue.description,
          waitMinutes: queue.waitMinutes,
          length: queue.length,
          isOpen: queue.isOpen,
          isFull: queue.isFull,
        })),
      };
    }
    case "notifications":
      return {
        kind: "notifications",
        items: context.notifications.map((notification) => ({
          id: `n${notification.index}`,
          message: notification.message,
          type: notification.type.toLowerCase() as "queue_update" | "status_change",
          read: notification.read,
          createdAt: notification.createdAt,
        })),
        unreadCount: context.unreadCount,
      };
    case "history":
      return {
        kind: "history",
        items: context.history.map((item) => ({
          queueName: item.queueName,
          outcome: item.outcome.toLowerCase() as "served" | "left" | "removed",
          endedAt: item.endedAt,
        })),
      };
    case "approvals":
      if (!context.canManage) {
        return { kind: "notice", tone: "info", text: "Approvals are for queue staff." };
      }
      return {
        kind: "approvals",
        items: context.approvals.map((approval) => ({
          entryId: approval.entryId,
          queueId: approval.queueId,
          personName: approval.personName,
          queueName: approval.queueName,
          joinedAt: approval.joinedAt,
        })),
      };
    case "reports":
      if (!context.canReport) {
        return {
          kind: "notice",
          tone: "info",
          text: "Reports is available to queue admins and organization owners.",
        };
      }
      return {
        kind: "reports",
        items: context.reportTypes.map((report) => ({
          report,
          ...REPORT_ITEMS[report],
        })),
      };
    case "profile":
      return {
        kind: "profile",
        name: context.user.name,
        role: context.user.role,
        provider: context.user.provider,
        hasPhone: context.user.hasPhone,
      };
  }
}

export function buildBlocks(kinds: ModelBlockKind[], context: AssistantContext): AssistantBlock[] {
  const blocks: AssistantBlock[] = [];
  const seen = new Set<ModelBlockKind>();
  for (const kind of kinds) {
    if (seen.has(kind)) continue;
    seen.add(kind);
    blocks.push(block(kind, context));
  }
  return blocks;
}

export function buildNotices(outcomes: ActionOutcome[]): AssistantBlock[] {
  return outcomes.map((outcome) => ({
    kind: "notice",
    tone: outcome.ok ? "success" : "error",
    text: outcome.message,
  }));
}