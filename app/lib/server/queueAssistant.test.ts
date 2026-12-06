import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { answerAssistant } from "./queueAssistant";
import * as repo from "./repo";
import { resetStore } from "./store";

const request = new Request("http://localhost/api/me/queue-assistant", { method: "POST" });

async function user(userId: string) {
  return (await repo.findUserById(userId))!;
}

beforeEach(async () => {
  await resetStore();
  vi.stubEnv("GEMINI_API_KEY", "");
  vi.stubEnv("GEMINI_MODEL", "");
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("answerAssistant", () => {
  it("answers from live data with basic help and a status card", async () => {
    const turn = await answerAssistant(request, await user("u3"), {
      kind: "ask",
      message: "What's my status?",
      screen: "status",
    });

    expect(turn.source).toBe("basic");
    expect(turn.blocks[0].kind).toBe("status");
    expect(turn.reply).toContain("Equipment Checkout");
  });

  it("runs an action click and reports the outcome", async () => {
    const turn = await answerAssistant(request, await user("u3"), {
      kind: "action",
      action: { type: "leave", queueId: "q6" },
      screen: "status",
    });

    expect(turn.source).toBe("action");
    expect(turn.reply).toBe("Left Equipment Checkout.");
    expect(turn.blocks.some((block) => block.kind === "notice" && block.tone === "success")).toBe(true);
    expect(turn.actions.map((action) => action.type)).toContain("join");
    expect((await repo.findEntry("e15"))?.status).toBe("CANCELLED");
  });

  it("keeps a stale click inside an error turn", async () => {
    const leave = { kind: "action" as const, action: { type: "leave" as const, queueId: "q6" }, screen: "status" as const };
    await answerAssistant(request, await user("u3"), leave);
    const turn = await answerAssistant(request, await user("u3"), leave);

    expect(turn.reply).toBe("That action is not available right now.");
    expect(turn.blocks.some((block) => block.kind === "notice" && block.tone === "error")).toBe(true);
    expect(turn.actions).toEqual([]);
  });
});