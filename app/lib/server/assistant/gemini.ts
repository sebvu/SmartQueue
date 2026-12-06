import {
  ASSISTANT_CONTEXT_SCREENS,
  REPORT_TYPES,
  type AssistantHistoryTurn,
} from "@/app/lib/assistantTypes";
import { ASSISTANT, LIMITS } from "../config";
import type { AssistantContext } from "./context";
import { ACTION_TYPES, buildPrompt } from "./prompt";
import { MODEL_BLOCK_KINDS, type ModelAction, type ModelBlockKind, type ModelTurn } from "./modelTypes";

// One Gemini turn. Any failure returns null so the caller can fall back; nothing here throws.

const ENDPOINT = "https://generativelanguage.googleapis.com/v1beta/models";
const SUGGESTION_MAX = 60;
const SUGGESTION_COUNT = 3;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isIndex(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= 0;
}

function oneOf<T extends string>(value: unknown, allowed: readonly T[]): value is T {
  return typeof value === "string" && (allowed as readonly string[]).includes(value);
}

function parseAction(value: unknown): ModelAction | null {
  if (!isRecord(value) || !oneOf(value.type, ACTION_TYPES)) return null;

  switch (value.type) {
    case "join":
    case "leave":
      return isIndex(value.queueIndex) ? { type: value.type, queueIndex: value.queueIndex } : null;
    case "approve":
    case "decline":
      return isIndex(value.approvalIndex) ? { type: value.type, approvalIndex: value.approvalIndex } : null;
    case "go":
      return oneOf(value.screen, ASSISTANT_CONTEXT_SCREENS) ? { type: "go", screen: value.screen } : null;
    case "download_report":
      return oneOf(value.report, REPORT_TYPES) && oneOf(value.format, ["csv", "pdf"] as const)
        ? { type: "download_report", report: value.report, format: value.format }
        : null;
    case "mark_read_all":
      return { type: "mark_read_all" };
    case "refresh":
      return { type: "refresh" };
  }
}

export function parseModelTurn(raw: string): ModelTurn | null {
  if (typeof raw !== "string") return null;

  const text = raw.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    const start = text.indexOf("{");
    const end = text.lastIndexOf("}");
    if (start === -1 || end <= start) return null;
    try {
      value = JSON.parse(text.slice(start, end + 1));
    } catch {
      return null;
    }
  }
  if (!isRecord(value)) return null;

  const reply = typeof value.reply === "string" ? value.reply.trim() : "";
  if (!reply) return null;
  if (!Array.isArray(value.blocks) || !Array.isArray(value.actions) || !Array.isArray(value.suggestions)) {
    return null;
  }

  const blocks = [...new Set(value.blocks.filter((block): block is ModelBlockKind => oneOf(block, MODEL_BLOCK_KINDS)))];

  const actions: ModelAction[] = [];
  for (const item of value.actions) {
    if (actions.length >= ASSISTANT.maxActions) break;
    const action = parseAction(item);
    if (action) actions.push(action);
  }

  const suggestions: string[] = [];
  for (const item of value.suggestions) {
    if (typeof item !== "string") continue;
    const suggestion = item.trim().slice(0, SUGGESTION_MAX);
    if (suggestion && !suggestions.includes(suggestion)) suggestions.push(suggestion);
    if (suggestions.length >= SUGGESTION_COUNT) break;
  }

  return { reply: reply.slice(0, LIMITS.assistantReplyMax), blocks, actions, suggestions };
}

export async function askGemini(
  context: AssistantContext,
  message: string,
  history: AssistantHistoryTurn[],
  signal?: AbortSignal
): Promise<ModelTurn | null> {
  const key = process.env.GEMINI_API_KEY?.trim();
  if (!key) return null;

  try {
    const { system, contents, schema } = buildPrompt(context, message, history);
    const timeout = AbortSignal.timeout(ASSISTANT.timeoutMs);
    const model = encodeURIComponent(ASSISTANT.model).replace(/^models%2F/i, "models/");
    const response = await fetch(`${ENDPOINT}/${model}:generateContent`, {
      method: "POST",
      headers: { "x-goog-api-key": key, "content-type": "application/json" },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: system }] },
        contents,
        generationConfig: {
          responseMimeType: "application/json",
          responseSchema: schema,
          temperature: 0.2,
          maxOutputTokens: ASSISTANT.maxOutputTokens,
        },
      }),
      signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
    });

    if (!response.ok) {
      console.warn(`assistant gemini http ${response.status}`);
      return null;
    }

    const payload: unknown = await response.json();
    const candidate = isRecord(payload) && Array.isArray(payload.candidates) ? payload.candidates[0] : null;
    if (!isRecord(candidate) || candidate.finishReason !== "STOP") {
      console.warn("assistant gemini finish");
      return null;
    }

    const parts = isRecord(candidate.content) ? candidate.content.parts : null;
    const text = Array.isArray(parts) && isRecord(parts[0]) ? parts[0].text : null;
    if (typeof text !== "string" || !text.trim()) {
      console.warn("assistant gemini empty");
      return null;
    }

    const turn = parseModelTurn(text);
    if (!turn) {
      console.warn("assistant gemini parse");
      return null;
    }
    return turn;
  } catch {
    console.warn("assistant gemini error");
    return null;
  }
}