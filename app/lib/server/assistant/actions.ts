import {
  ASSISTANT_CONTEXT_SCREENS,
  type AssistantAction,
  type AssistantActionView,
  type AssistantContextScreen,
  type AssistantReportType,
} from "@/app/lib/assistantTypes";
import { SCREEN_LABELS } from "@/app/lib/assistantScreens";
import { requireLinePermission } from "../access";
import { ASSISTANT } from "../config";
import { ApiError } from "../http";
import { decideApproval } from "../lineService";
import { addNotification, markAllNotificationsRead } from "../notificationService";
import { joinQueue, leaveQueue } from "../queueUserService";
import * as repo from "../repo";
import { TITLES } from "../reportService";
import type { User } from "../types";
import type { AssistantContext } from "./context";
import type { ModelAction } from "./modelTypes";

export type ActionOutcome = {
  action: AssistantAction;
  ok: boolean;
  message: string;
};

export const ACTION_LABELS: Record<AssistantAction["type"], string> = {
  join: "Join",
  leave: "Leave",
  mark_read_all: "Mark all read",
  approve: "Approve",
  decline: "Decline",
  restore: "Undo approve",
  go: "Open",
  download_report: "Download",
  refresh: "Refresh",
};

const FALLBACK_ERROR = "Something went wrong. Try again.";
const FORMATS = ["csv", "pdf"] as const;

function validFormat(format: unknown): format is "csv" | "pdf" {
  return (FORMATS as readonly unknown[]).includes(format);
}

function joinable(queue: { isOpen: boolean; isFull: boolean }): boolean {
  return queue.isOpen && !queue.isFull;
}

function goAllowed(screen: AssistantContextScreen, context: AssistantContext): boolean {
  if (!ASSISTANT_CONTEXT_SCREENS.includes(screen)) return false;
  if (screen === "reports") return context.canReport;
  if (screen === "admin") return context.canManage;
  return true;
}

function downloadAllowed(report: AssistantReportType, context: AssistantContext): boolean {
  return context.canReport && context.reportTypes.includes(report);
}

function dedupeKey(action: AssistantAction): string {
  // Approve and decline answer the same request, so a model that sends both keeps only the first.
  const type = action.type === "approve" || action.type === "decline" ? "decision" : action.type;
  return [
    type,
    "queueId" in action ? action.queueId : "",
    "entryId" in action ? action.entryId : "",
    "screen" in action ? action.screen : "",
    "report" in action ? action.report : "",
    "format" in action ? action.format : "",
  ].join("|");
}

function resolveModelAction(action: ModelAction, context: AssistantContext): AssistantAction | null {
  switch (action.type) {
    case "join": {
      const queue = context.openQueues[action.queueIndex];
      return queue && joinable(queue) ? { type: "join", queueId: queue.queueId } : null;
    }
    case "leave": {
      const queueId =
        context.openQueues[action.queueIndex]?.queueId ??
        context.activeEntries[action.queueIndex]?.queueId;
      if (!queueId || !context.activeEntries.some((entry) => entry.queueId === queueId)) return null;
      return { type: "leave", queueId };
    }
    case "approve":
    case "decline": {
      const approval = context.approvals[action.approvalIndex];
      return approval
        ? { type: action.type, queueId: approval.queueId, entryId: approval.entryId }
        : null;
    }
    case "go":
      return goAllowed(action.screen, context) ? { type: "go", screen: action.screen } : null;
    case "download_report":
      return downloadAllowed(action.report, context) && validFormat(action.format)
        ? { type: "download_report", report: action.report, format: action.format }
        : null;
    case "mark_read_all":
      return { type: "mark_read_all" };
    case "refresh":
      return { type: "refresh" };
  }
}

export function resolveActions(actions: ModelAction[], context: AssistantContext): AssistantAction[] {
  const resolved: AssistantAction[] = [];
  const seen = new Set<string>();
  for (const action of actions) {
    if (resolved.length >= ASSISTANT.maxActions) break;
    const normalized = resolveModelAction(action, context);
    if (!normalized) continue;
    const key = dedupeKey(normalized);
    if (seen.has(key)) continue;
    seen.add(key);
    resolved.push(normalized);
  }
  return resolved;
}

export function normalizeAction(
  action: AssistantAction,
  context: AssistantContext
): AssistantAction | null {
  switch (action.type) {
    case "join": {
      const queue = context.openQueues.find((item) => item.queueId === action.queueId);
      return queue && joinable(queue) ? action : null;
    }
    case "leave":
      return context.activeEntries.some((entry) => entry.queueId === action.queueId) ? action : null;
    case "approve":
    case "decline":
      return context.approvals.some(
        (approval) => approval.entryId === action.entryId && approval.queueId === action.queueId
      ) && action.entryId
        ? action
        : null;
    case "restore":
      // The entry may sit in an inactive managed queue that is in neither context list; the
      // execution path reloads the entry and re-checks the permission and its status.
      return action.entryId && action.personName ? action : null;
    case "go":
      return goAllowed(action.screen, context) ? action : null;
    case "download_report":
      return downloadAllowed(action.report, context) && validFormat(action.format) ? action : null;
    case "mark_read_all":
    case "refresh":
      return action;
  }
}

export async function executeActions(
  request: Request,
  user: User,
  actions: AssistantAction[],
  context: AssistantContext
): Promise<ActionOutcome[]> {
  const outcomes: ActionOutcome[] = [];
  const seen = new Set<string>();
  let processed = 0;
  for (const action of actions) {
    if (processed >= ASSISTANT.maxActions) break;
    const key = dedupeKey(action);
    if (seen.has(key)) continue;
    seen.add(key);
    processed += 1;
    try {
      switch (action.type) {
        case "join": {
          const name = context.openQueues.find((queue) => queue.queueId === action.queueId)?.name ?? "the queue";
          await joinQueue(user.userId, action.queueId);
          outcomes.push({ action, ok: true, message: `Joined ${name}.` });
          break;
        }
        case "leave": {
          const name =
            context.activeEntries.find((entry) => entry.queueId === action.queueId)?.queueName ?? "the queue";
          await leaveQueue(user.userId, action.queueId);
          outcomes.push({ action, ok: true, message: `Left ${name}.` });
          break;
        }
        case "mark_read_all":
          await markAllNotificationsRead(user.userId);
          outcomes.push({ action, ok: true, message: "Marked every alert as read." });
          break;
        case "approve":
        case "decline": {
          const approval = context.approvals.find(
            (item) => item.entryId === action.entryId && item.queueId === action.queueId
          );
          const personName = approval?.personName ?? "them";
          const queueName =
            approval?.queueName ??
            context.openQueues.find((queue) => queue.queueId === action.queueId)?.name ??
            "the queue";
          await decideApproval(request, action.queueId, action.entryId, {
            approve: action.type === "approve",
          });
          outcomes.push({
            action,
            ok: true,
            message:
              action.type === "approve"
                ? `Approved ${personName} for ${queueName}.`
                : `Declined ${personName} for ${queueName}.`,
          });
          break;
        }
        case "restore": {
          const entry = await repo.findEntry(action.entryId);
          await requireLinePermission(request, action.queueId, "approve");
          if (!entry || entry.queueId !== action.queueId) {
            throw new ApiError(404, "NOT_FOUND", "That person is not in this queue.");
          }
          if (entry.status !== "WAITING" && entry.status !== "FIRST_IN_LINE") {
            throw new ApiError(409, "NOT_WAITING", "That person is not waiting in this queue.");
          }
          const person = await repo.findUserById(entry.userId);
          const personName = person?.name ?? action.personName;
          await repo.setEntryStatus(action.entryId, "PENDING_APPROVAL");
          await addNotification(
            entry.userId,
            action.entryId,
            "STATUS_CHANGE",
            "Your join request is back under review."
          );
          outcomes.push({
            action,
            ok: true,
            message: `Moved ${personName} back to awaiting approval.`,
          });
          break;
        }
        case "go":
        case "download_report":
        case "refresh":
          break;
      }
    } catch (error) {
      outcomes.push({
        action,
        ok: false,
        message: error instanceof ApiError ? error.message : FALLBACK_ERROR,
      });
    }
  }
  return outcomes;
}

export function followUps(outcomes: ActionOutcome[], context: AssistantContext): AssistantActionView[] {
  const chips: AssistantActionView[] = [];
  const seen = new Set<string>();
  for (const outcome of outcomes) {
    if (!outcome.ok) continue;
    const action = outcome.action;
    let chip: AssistantActionView | undefined;
    switch (action.type) {
      case "join":
        chip = { type: "leave", queueId: action.queueId, label: "Undo join", tone: "ghost" };
        break;
      case "leave":
        chip = { type: "join", queueId: action.queueId, label: "Rejoin", tone: "primary" };
        break;
      case "approve": {
        const approval = context.approvals.find((item) => item.entryId === action.entryId);
        chip = {
          type: "restore",
          queueId: action.queueId,
          entryId: action.entryId,
          personName: approval?.personName ?? "them",
          label: "Undo approve",
          tone: "ghost",
        };
        break;
      }
      case "decline":
      case "restore":
        chip = { type: "go", screen: "admin", label: "Open admin", tone: "ghost" };
        break;
    }
    if (!chip) continue;
    const key = dedupeKey(chip);
    if (seen.has(key)) continue;
    seen.add(key);
    chips.push(chip);
  }
  return chips;
}

export function clientActions(
  actions: AssistantAction[],
  context: AssistantContext
): AssistantActionView[] {
  const chips: AssistantActionView[] = [];
  for (const action of actions) {
    if (action.type === "go" && goAllowed(action.screen, context)) {
      chips.push({ ...action, label: `Open ${SCREEN_LABELS[action.screen]}`, tone: "ghost" });
    }
    if (action.type === "download_report" && downloadAllowed(action.report, context)) {
      chips.push({
        ...action,
        label: `Download ${TITLES[action.report].title} ${action.format}`,
        tone: "ghost",
      });
    }
    if (action.type === "refresh") {
      chips.push({ ...action, label: "Refresh", tone: "ghost" });
    }
  }
  return chips;
}