import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ASSISTANT, LIMITS } from "./config";
import { buildAssistantContext, type AssistantContext } from "./assistant/context";
import { askGemini, parseModelTurn } from "./assistant/gemini";
import { MODEL_BLOCK_KINDS } from "./assistant/modelTypes";
import * as repo from "./repo";
import { resetStore } from "./store";

const ORIGINAL_KEY = process.env.GEMINI_API_KEY;

function stubFetch(body: unknown = {}) {
  const fetchMock = vi.fn<typeof fetch>(async () => ({
    ok: true,
    status: 200,
    json: async () => body,
  } as Response));
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

function geminiBody(turn: unknown) {
  return {
    candidates: [{ finishReason: "STOP", content: { parts: [{ text: JSON.stringify(turn) }] } }],
  };
}

function textBody(text: string) {
  return { candidates: [{ finishReason: "STOP", content: { parts: [{ text }] } }] };
}

function sentBody(fetchMock: ReturnType<typeof stubFetch>): {
  contents: { role: string; parts: { text: string }[] }[];
  systemInstruction: unknown;
  generationConfig: Record<string, unknown>;
} {
  return JSON.parse(fetchMock.mock.calls[0][1]!.body as string);
}

function contextText(fetchMock: ReturnType<typeof stubFetch>): string {
  const contents = sentBody(fetchMock).contents;
  return contents[contents.length - 1].parts[0].text;
}

function contextJson(text: string): Record<string, unknown> {
  const start = text.indexOf("CONTEXT:\n") + "CONTEXT:\n".length;
  const end = text.indexOf("\n\nQUESTION:");
  return JSON.parse(text.slice(start, end));
}

async function contextFor(userId: string, screen: AssistantContext["screen"] = "status") {
  return buildAssistantContext((await repo.findUserById(userId))!, screen);
}

beforeEach(async () => {
  await resetStore();
  process.env.GEMINI_API_KEY = "test-key";
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  if (ORIGINAL_KEY === undefined) delete process.env.GEMINI_API_KEY;
  else process.env.GEMINI_API_KEY = ORIGINAL_KEY;
});

describe("askGemini", () => {
  it("sends context facts and the schema, and keeps out contact details and ids", async () => {
    const base = await contextFor("u3");
    const context: AssistantContext = {
      ...base,
      canManage: true,
      approvals: [
        {
          index: 0,
          entryId: "ap-test",
          queueId: "q6",
          personName: "Riley Student",
          queueName: "Equipment Checkout",
          joinedAt: "2026-10-05T12:00:00",
        },
      ],
    };
    const fetchMock = stubFetch(geminiBody({ reply: "One approval.", blocks: ["approvals"], actions: [], suggestions: [] }));

    await askGemini(context, "what needs approval?", []);

    const text = contextText(fetchMock);
    expect(text).toContain("Equipment Checkout");
    expect(text).not.toContain("sam@example.com");
    expect(text).not.toContain("e15");
    expect(text).not.toContain("ap-test");
    expect(text).not.toContain("q6");

    const sent = contextJson(text);
    expect((sent.entry as Record<string, unknown>).queueId).toBeUndefined();
    expect((sent.activeEntries as Record<string, unknown>[])[0].queueId).toBeUndefined();
    expect((sent.openQueues as Record<string, unknown>[])[0].queueId).toBeUndefined();
    expect((sent.approvals as Record<string, unknown>[])[0].entryId).toBeUndefined();
    expect((sent.approvals as Record<string, unknown>[])[0].queueId).toBeUndefined();
    expect((sent.approvals as Record<string, unknown>[])[0].personName).toBe("Riley Student");

    const body = sentBody(fetchMock);
    expect(JSON.stringify(body.systemInstruction)).toContain(context.now.slice(0, 10));
    expect(body.generationConfig.responseSchema).toBeTruthy();
  });

  it("uses the configured model and structured JSON mode", async () => {
    const fetchMock = stubFetch(geminiBody({ reply: "Hi.", blocks: [], actions: [], suggestions: [] }));

    await askGemini(await contextFor("u3"), "hello", []);

    const [url, init] = fetchMock.mock.calls[0];
    expect(String(url)).toContain(ASSISTANT.model);
    expect((init!.headers as Record<string, string>)["x-goog-api-key"]).toBe("test-key");
    const body = sentBody(fetchMock);
    expect(body.generationConfig.responseMimeType).toBe("application/json");
    expect(body.generationConfig.temperature).toBe(0.2);
    expect(body.generationConfig.maxOutputTokens).toBe(ASSISTANT.maxOutputTokens);
    expect(init!.signal).toBeInstanceOf(AbortSignal);
  });

  it("maps history to model roles and keeps only the last six trimmed turns", async () => {
    const fetchMock = stubFetch(geminiBody({ reply: "Hi.", blocks: [], actions: [], suggestions: [] }));
    const history = Array.from({ length: 8 }, (_, index) => ({
      role: index % 2 ? ("assistant" as const) : ("user" as const),
      text: `  turn ${index}  `,
    }));

    await askGemini(await contextFor("u3"), "hello", history);

    const contents = sentBody(fetchMock).contents;
    expect(contents).toHaveLength(7);
    expect(contents[0].parts[0].text).toBe("turn 2");
    expect(contents[1].role).toBe("model");
    expect(contents[6].role).toBe("user");
    expect(contents[6].parts[0].text).toContain("CONTEXT:\n");
  });

  it("returns null with a blank key and makes no fetch", async () => {
    const fetchMock = stubFetch(geminiBody({}));
    process.env.GEMINI_API_KEY = "   ";

    await expect(askGemini(await contextFor("u3"), "hello", [])).resolves.toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("returns null on non-JSON, empty reply, abort and 429", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const context = await contextFor("u3");

    const nonJson = stubFetch({ candidates: [{ finishReason: "STOP", content: { parts: [{ text: "not json" }] } }] });
    await expect(askGemini(context, "a", [])).resolves.toBeNull();
    expect(nonJson).toHaveBeenCalled();

    stubFetch(geminiBody({ reply: "   ", blocks: [], actions: [], suggestions: [] }));
    await expect(askGemini(context, "b", [])).resolves.toBeNull();

    vi.stubGlobal("fetch", vi.fn(async () => {
      throw Object.assign(new Error("aborted"), { name: "AbortError" });
    }));
    await expect(askGemini(context, "c", [])).resolves.toBeNull();

    vi.stubGlobal("fetch", vi.fn(async () => ({ ok: false, status: 429, json: async () => ({}) })));
    await expect(askGemini(context, "d", [])).resolves.toBeNull();

    expect(console.warn).toHaveBeenCalled();
  });

  it("returns null for a non-STOP finish reason", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    stubFetch({ candidates: [{ finishReason: "MAX_TOKENS", content: { parts: [{ text: "{}" }] } }] });

    await expect(askGemini(await contextFor("u3"), "hello", [])).resolves.toBeNull();
  });

  it("keeps a 200-char queue name full of braces as valid JSON", async () => {
    const context = await contextFor("u3");
    const braces = "{".repeat(100) + "}".repeat(100);
    const named: AssistantContext = {
      ...context,
      openQueues: context.openQueues.map((queue, index) => (index === 0 ? { ...queue, name: braces } : queue)),
    };
    const fetchMock = stubFetch(geminiBody({ reply: "Hi.", blocks: ["queues"], actions: [], suggestions: [] }));

    await askGemini(named, "what are the queues?", []);

    const text = contextText(fetchMock);
    expect(text).toContain(braces);
    expect((contextJson(text).openQueues as Record<string, unknown>[])[0].name).toBe(braces);
  });

  it("accepts fenced JSON from the model", async () => {
    stubFetch(textBody("```json\n" + JSON.stringify({ reply: "Hi.", blocks: ["status"], actions: [], suggestions: [] }) + "\n```"));

    const turn = await askGemini(await contextFor("u3"), "hello", []);

    expect(turn?.reply).toBe("Hi.");
  });
});

describe("parseModelTurn", () => {
  it("parses fenced JSON and drops unknown block kinds", () => {
    const turn = parseModelTurn(
      "```json\n" + JSON.stringify({ reply: "Hi.", blocks: ["status", "bogus", "status"], actions: [], suggestions: [] }) + "\n```"
    );

    expect(turn).not.toBeNull();
    expect(turn!.blocks).toEqual(["status"]);
  });

  it("keeps known actions, drops unknown types and out-of-enum screens, and drops extra properties", () => {
    const turn = parseModelTurn(
      JSON.stringify({
        reply: "Hi.",
        blocks: [],
        actions: [
          { type: "join", queueIndex: 1, extra: "x" },
          { type: "bogus", queueIndex: 2 },
          { type: "go", screen: "dashboard", queueIndex: 3 },
          { type: "go", screen: "moon" },
          { type: "approve", approvalIndex: 0 },
          { type: "approve" },
        ],
        suggestions: [],
      })
    );

    expect(turn!.actions).toEqual([
      { type: "join", queueIndex: 1 },
      { type: "go", screen: "dashboard" },
      { type: "approve", approvalIndex: 0 },
    ]);
  });

  it("drops a download_report with a bad report or format but keeps a valid one", () => {
    const bad = parseModelTurn(
      JSON.stringify({
        reply: "Hi.",
        blocks: [],
        actions: [{ type: "download_report", report: "summary", format: "docx" }],
        suggestions: [],
      })
    );
    expect(bad!.actions).toEqual([]);

    const good = parseModelTurn(
      JSON.stringify({
        reply: "Hi.",
        blocks: [],
        actions: [{ type: "download_report", report: "users", format: "pdf", extra: true }],
        suggestions: [],
      })
    );
    expect(good!.actions).toEqual([{ type: "download_report", report: "users", format: "pdf" }]);
  });

  it("caps actions at maxActions", () => {
    const actions = Array.from({ length: 5 }, (_, index) => ({ type: "join", queueIndex: index }));

    expect(parseModelTurn(JSON.stringify({ reply: "Hi.", blocks: [], actions, suggestions: [] }))!.actions).toHaveLength(
      ASSISTANT.maxActions
    );
  });

  it("caps the reply and suggestions, trims and dedupes suggestions", () => {
    const turn = parseModelTurn(
      JSON.stringify({
        reply: "a".repeat(2000),
        blocks: [],
        actions: [],
        suggestions: [" one ", "two", "one", "three", "four", "five", "six"],
      })
    );

    expect(turn!.reply).toHaveLength(LIMITS.assistantReplyMax);
    expect(turn!.suggestions).toEqual(["one", "two", "three", "four"]);
  });

  it("caps each suggestion at 60 characters", () => {
    const turn = parseModelTurn(
      JSON.stringify({ reply: "Hi.", blocks: [], actions: [], suggestions: ["s".repeat(80)] })
    );

    expect(turn!.suggestions).toEqual(["s".repeat(60)]);
  });

  it("returns null on structural failures", () => {
    expect(parseModelTurn("not json")).toBeNull();
    expect(parseModelTurn("[]")).toBeNull();
    expect(parseModelTurn(null as unknown as string)).toBeNull();
    expect(parseModelTurn(JSON.stringify({ reply: "", blocks: [], actions: [], suggestions: [] }))).toBeNull();
    expect(parseModelTurn(JSON.stringify({ reply: "   ", blocks: [], actions: [], suggestions: [] }))).toBeNull();
    expect(parseModelTurn(JSON.stringify({ reply: "Hi.", blocks: {}, actions: [], suggestions: [] }))).toBeNull();
    expect(parseModelTurn(JSON.stringify({ reply: "Hi.", blocks: [], actions: "no", suggestions: [] }))).toBeNull();
    expect(parseModelTurn(JSON.stringify({ reply: "Hi.", blocks: [], actions: [], suggestions: {} }))).toBeNull();
  });

  it("only keeps known block kinds", () => {
    const turn = parseModelTurn(
      JSON.stringify({ reply: "Hi.", blocks: MODEL_BLOCK_KINDS, actions: [], suggestions: [] })
    );

    expect(turn!.blocks).toEqual([...MODEL_BLOCK_KINDS]);
  });
});