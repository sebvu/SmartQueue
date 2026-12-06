import {
  type AssistantAction,
  type AssistantActionView,
  type AssistantAsk,
  type AssistantActionRequest,
  type AssistantBlock,
  type AssistantContextScreen,
  type AssistantReply,
} from "@/app/lib/assistantTypes";
import { defaultSuggestions } from "@/app/lib/assistantScreens";
import { buildBlocks, buildNotices } from "./assistant/blocks";
import {
  clientActions,
  executeActions,
  followUps,
  normalizeAction,
  resolveActions,
} from "./assistant/actions";
import { buildAssistantContext, type AssistantContext } from "./assistant/context";
import { fallbackTurn } from "./assistant/fallback";
import { askGemini } from "./assistant/gemini";
import type { ModelBlockKind } from "./assistant/modelTypes";
import { assertAssistantQuota, recordAssistantTurn } from "./assistant/rateLimit";
import { LIMITS } from "./config";
import type { User } from "./types";

export type { AssistantAsk, AssistantActionRequest };
export type AssistantRequest = AssistantAsk | AssistantActionRequest;
export type AssistantScreen = AssistantContextScreen | "assistant";

// The old page still imports the screen alias until the widget replaces it.
const SUGGESTION_CAP = 4;
const ACTION_CAP = 4;
const UNAVAILABLE = "That action is not available right now.";

function keyOf(action: AssistantActionView): string {
  return [
    action.type,
    "queueId" in action ? action.queueId : "",
    "entryId" in action ? action.entryId : "",
    "screen" in action ? action.screen : "",
    "report" in action ? action.report : "",
    "format" in action ? action.format : "",
  ].join("|");
}

function dedupe(actions: AssistantActionView[]): AssistantActionView[] {
  const seen = new Set<string>();
  const result: AssistantActionView[] = [];
  for (const action of actions) {
    const key = keyOf(action);
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(action);
    if (result.length >= ACTION_CAP) break;
  }
  return result;
}

function mergeSuggestions(primary: string[], screen: AssistantContextScreen): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  const add = (text: string) => {
    const value = text.trim();
    if (!value || seen.has(value)) return;
    seen.add(value);
    result.push(value);
  };
  primary.forEach(add);
  for (const suggestion of defaultSuggestions(screen)) {
    if (result.length >= 3) break;
    add(suggestion);
  }
  return result.slice(0, SUGGESTION_CAP);
}

function templateActions(
  reply: string,
  blocks: AssistantBlock[],
  context: AssistantContext
): AssistantActionView[] {
  const chips: AssistantActionView[] = [];
  const mentionsReports = /\breports?\b/i.test(reply) || blocks.some((block) => block.kind === "reports");
  if (mentionsReports && context.canReport) {
    chips.push({ type: "go", screen: "reports", label: "Open Reports", tone: "ghost" });
  }
  if (context.canManage && blocks.some((block) => block.kind === "approvals")) {
    chips.push({ type: "go", screen: "admin", label: "Open admin", tone: "ghost" });
  }
  return chips;
}

function logTurn(source: AssistantReply["source"], startedAt: number, turn: AssistantReply, ok: number) {
  const kinds = turn.blocks.map((block) => block.kind).join(",");
  const types = turn.actions.map((action) => action.type).join(",");
  console.info(
    `assistant turn ${source} ${Date.now() - startedAt}ms blocks=${kinds || "-"} actions=${types || "-"} ok=${ok}`
  );
}

function clampReply(reply: string): string {
  return reply.length > LIMITS.assistantReplyMax ? reply.slice(0, LIMITS.assistantReplyMax) : reply;
}

async function actionTurn(
  request: Request,
  user: User,
  input: AssistantActionRequest,
  context: AssistantContext,
  startedAt: number
): Promise<AssistantReply> {
  const normalized = normalizeAction(input.action, context);

  if (!normalized) {
    const turn: AssistantReply = {
      reply: UNAVAILABLE,
      blocks: [
        ...buildBlocks(["status"], context),
        { kind: "notice", tone: "error", text: UNAVAILABLE },
      ],
      actions: [],
      suggestions: mergeSuggestions([], input.screen),
      source: "action",
      screen: input.screen,
    };
    logTurn("action", startedAt, turn, 0);
    return turn;
  }

  const outcomes = await executeActions(request, user, [normalized], context);
  const fresh = await buildAssistantContext(user, input.screen, input.queueId);
  const notices = buildNotices(outcomes);
  const messages = outcomes.map((outcome) => outcome.message).filter(Boolean);

  const turn: AssistantReply = {
    reply: clampReply(messages.join(" ") || "Here is what I found."),
    blocks: [...buildBlocks(["status"], fresh), ...notices],
    actions: dedupe(followUps(outcomes, context)),
    suggestions: mergeSuggestions([], input.screen),
    source: "action",
    screen: input.screen,
  };

  logTurn("action", startedAt, turn, outcomes.filter((outcome) => outcome.ok).length);
  return turn;
}

async function askTurn(
  request: Request,
  user: User,
  input: AssistantAsk,
  context: AssistantContext,
  startedAt: number
): Promise<AssistantReply> {
  const model = await askGemini(context, input.message, input.history ?? []);
  const source: AssistantReply["source"] = model ? "ai" : "basic";
  const effective = model ?? fallbackTurn(input.message, context);

  const requested = new Set((model?.actions ?? []).map((action) => JSON.stringify(action))).size;
  const resolved = resolveActions(effective.actions, context);
  const dropped = requested > resolved.length;
  const outcomes = await executeActions(request, user, resolved, context);
  const fresh = await buildAssistantContext(user, input.screen, input.queueId);

  // Cards show the state after any actions so a join or mark-read is reflected immediately.
  const blocks: AssistantBlock[] = buildBlocks(effective.blocks as ModelBlockKind[], fresh);
  if (dropped) {
    blocks.push({
      kind: "notice",
      tone: "info",
      text: "Some actions are not available for this account or screen.",
    });
  }
  blocks.push(...buildNotices(outcomes));

  const actions = dedupe([
    ...followUps(outcomes, context),
    ...clientActions(
      effective.actions.filter(
        (action) => action.type === "go" || action.type === "download_report" || action.type === "refresh"
      ) as AssistantAction[],
      context
    ),
    ...templateActions(effective.reply, blocks, fresh),
  ]);

  const firstMessage = outcomes.find((outcome) => outcome.message)?.message;
  const turn: AssistantReply = {
    reply: clampReply(effective.reply.trim() || firstMessage || "Here is what I found."),
    blocks,
    actions,
    suggestions: mergeSuggestions(effective.suggestions, input.screen),
    source,
    screen: input.screen,
  };

  logTurn(source, startedAt, turn, outcomes.filter((outcome) => outcome.ok).length);
  return turn;
}

// One assistant turn: quota, an authoritative context, then either a model/fallback answer with
// its actions or a single clicked action. Nothing below turns a normal failure into a 500.
export async function answerAssistant(
  request: Request,
  user: User,
  input: AssistantRequest
): Promise<AssistantReply> {
  const startedAt = Date.now();
  await assertAssistantQuota(user.userId);
  await recordAssistantTurn(user.userId);

  const context = await buildAssistantContext(user, input.screen, input.queueId);
  if (input.kind === "action") {
    return actionTurn(request, user, input, context, startedAt);
  }
  return askTurn(request, user, input, context, startedAt);
}