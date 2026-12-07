import {
  ASSISTANT_CONTEXT_SCREENS,
  REPORT_TYPES,
  type AssistantAction,
  type AssistantContextScreen,
  type AssistantHistoryTurn,
  type AssistantReportType,
} from "@/app/lib/assistantTypes";
import { requireUser } from "@/app/lib/server/auth";
import { LIMITS } from "@/app/lib/server/config";
import { ApiError, handle, ok, readJson } from "@/app/lib/server/http";
import { answerAssistant, type AssistantRequest } from "@/app/lib/server/queueAssistant";
import { parseBody } from "@/app/lib/server/validation";

const ACTION_TYPES = [
  "join",
  "leave",
  "mark_read_all",
  "approve",
  "decline",
  "restore",
  "go",
  "download_report",
  "refresh",
] as const;

const FORMATS = ["csv", "pdf"] as const;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function textField(
  raw: Record<string, unknown>,
  name: string,
  max: number,
  fields: Record<string, string>,
  label = name
): string | undefined {
  const value = raw[name];
  if (typeof value !== "string" || !value.trim()) {
    fields[`action.${name}`] = `${label} is required.`;
    return undefined;
  }
  const text = value.trim();
  if (text.length > max) {
    fields[`action.${name}`] = `${label} must be at most ${max} characters.`;
    return undefined;
  }
  return text;
}

function readAction(raw: unknown, fields: Record<string, string>): AssistantAction | undefined {
  if (!isRecord(raw)) {
    fields.action = "Action is required.";
    return undefined;
  }
  if (typeof raw.type !== "string" || !(ACTION_TYPES as readonly string[]).includes(raw.type)) {
    fields["action.type"] = `Action type must be one of: ${ACTION_TYPES.join(", ")}.`;
    return undefined;
  }
  const type = raw.type as AssistantAction["type"];

  switch (type) {
    case "join":
    case "leave": {
      const queueId = textField(raw, "queueId", 50, fields, "Queue");
      return queueId ? { type, queueId } : undefined;
    }
    case "approve":
    case "decline": {
      const queueId = textField(raw, "queueId", 50, fields, "Queue");
      const entryId = textField(raw, "entryId", 50, fields, "Entry");
      return queueId && entryId ? { type, queueId, entryId } : undefined;
    }
    case "restore": {
      const queueId = textField(raw, "queueId", 50, fields, "Queue");
      const entryId = textField(raw, "entryId", 50, fields, "Entry");
      const personName = textField(raw, "personName", LIMITS.nameMax, fields, "Person name");
      return queueId && entryId && personName ? { type, queueId, entryId, personName } : undefined;
    }
    case "go": {
      if (
        typeof raw.screen !== "string" ||
        !(ASSISTANT_CONTEXT_SCREENS as readonly string[]).includes(raw.screen)
      ) {
        fields["action.screen"] = `Screen must be one of: ${ASSISTANT_CONTEXT_SCREENS.join(", ")}.`;
        return undefined;
      }
      return { type, screen: raw.screen as AssistantContextScreen };
    }
    case "download_report": {
      if (typeof raw.report !== "string" || !(REPORT_TYPES as readonly string[]).includes(raw.report)) {
        fields["action.report"] = `Report must be one of: ${REPORT_TYPES.join(", ")}.`;
        return undefined;
      }
      if (typeof raw.format !== "string" || !(FORMATS as readonly string[]).includes(raw.format)) {
        fields["action.format"] = `Format must be one of: ${FORMATS.join(", ")}.`;
        return undefined;
      }
      return {
        type,
        report: raw.report as AssistantReportType,
        format: raw.format as "csv" | "pdf",
      };
    }
    case "mark_read_all":
    case "refresh":
      return { type };
  }
}

function readHistory(
  raw: unknown,
  fields: Record<string, string>
): AssistantHistoryTurn[] | undefined {
  if (raw === undefined) return undefined;
  if (!Array.isArray(raw)) {
    fields.history = "History must be a list.";
    return undefined;
  }
  if (raw.length > LIMITS.assistantHistoryTurns) {
    fields.history = `History must have at most ${LIMITS.assistantHistoryTurns} turns.`;
  }

  const history: AssistantHistoryTurn[] = [];
  raw.slice(0, LIMITS.assistantHistoryTurns).forEach((item, index) => {
    if (!isRecord(item)) {
      fields[`history.${index}`] = "Turn must be an object.";
      return;
    }
    if (item.role !== "user" && item.role !== "assistant") {
      fields[`history.${index}.role`] = "Role must be user or assistant.";
      return;
    }
    if (
      typeof item.text !== "string" ||
      !item.text.trim() ||
      item.text.trim().length > LIMITS.assistantMessageMax
    ) {
      fields[`history.${index}.text`] =
        `Text must be between 1 and ${LIMITS.assistantMessageMax} characters.`;
      return;
    }
    history.push({ role: item.role, text: item.text.trim() });
  });
  return history;
}

export const POST = handle(async (request: Request) => {
  const raw = await readJson(request);
  if (!isRecord(raw)) {
    throw new ApiError(400, "VALIDATION_ERROR", "Some fields are invalid.", {
      body: "Must be an object.",
    });
  }

  const fields: Record<string, string> = {};
  const kind = (raw.kind === undefined ? "ask" : raw.kind) as "ask" | "action";
  if (kind !== "ask" && kind !== "action") {
    fields.kind = "Kind must be ask or action.";
  }

  const rules = {
    screen: { type: "enum" as const, values: ASSISTANT_CONTEXT_SCREENS },
    queueId: { type: "string" as const, maxLength: 50, required: false },
    ...(kind === "ask"
      ? {
          message: {
            type: "string" as const,
            minLength: 1,
            maxLength: LIMITS.assistantMessageMax,
          },
        }
      : {}),
  };
  let value: {
    screen: AssistantContextScreen;
    queueId?: string;
    message?: string;
  };
  try {
    value = parseBody(raw, rules);
  } catch (error) {
    if (!(error instanceof ApiError)) throw error;
    // Keep going so action/history problems are reported in the same response.
    Object.assign(fields, error.fields ?? {});
    value = { screen: raw.screen as AssistantContextScreen, queueId: undefined, message: undefined };
  }

  const action = kind === "action" ? readAction(raw.action, fields) : undefined;
  const history = kind === "ask" ? readHistory(raw.history, fields) : undefined;
  if (Object.keys(fields).length) {
    throw new ApiError(400, "VALIDATION_ERROR", "Some fields are invalid.", fields);
  }

  const user = await requireUser(request);

  const body: AssistantRequest =
    kind === "action"
      ? { kind: "action", action: action!, screen: value.screen, queueId: value.queueId }
      : {
          kind: "ask",
          message: value.message!,
          screen: value.screen,
          queueId: value.queueId,
          history,
        };

  const turn = await answerAssistant(request, user, body);
  return ok(turn, { headers: { "Cache-Control": "private, no-store" } });
});