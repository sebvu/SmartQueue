import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST } from "@/app/api/me/queue-assistant/route";
import { createSession } from "./auth";
import * as repo from "./repo";
import { resetStore } from "./store";

async function headers(userId?: string): Promise<Record<string, string>> {
  const result: Record<string, string> = { "Content-Type": "application/json" };
  if (userId) result.Authorization = "Bearer " + (await createSession(userId));
  return result;
}

async function post(body: unknown, userId?: string): Promise<Response> {
  return POST(
    new Request("http://localhost/api/me/queue-assistant", {
      method: "POST",
      headers: await headers(userId),
      body: JSON.stringify(body),
    })
  );
}

function modelTurn(turn: unknown) {
  return Response.json({
    candidates: [{ finishReason: "STOP", content: { parts: [{ text: JSON.stringify(turn) }] } }],
  });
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

describe("POST /api/me/queue-assistant", () => {
  it("requires sign-in", async () => {
    const response = await post({ kind: "ask", message: "hello", screen: "dashboard" });
    expect(response.status).toBe(401);
  });

  it("rejects a blank, oversized or unknown screen", async () => {
    expect((await post({ kind: "ask", message: "   ", screen: "dashboard" }, "u3")).status).toBe(400);
    expect((await post({ kind: "ask", message: "a".repeat(501), screen: "dashboard" }, "u3")).status).toBe(400);
    expect((await post({ kind: "ask", message: "hello", screen: "nowhere" }, "u3")).status).toBe(400);
    expect((await post({ kind: "ask", message: "hello" }, "u3")).status).toBe(400);
  });

  it("returns model text and real blocks when the model answers", async () => {
    vi.stubEnv("GEMINI_API_KEY", "test-key");
    vi.stubGlobal(
      "fetch",
      vi.fn<typeof fetch>().mockResolvedValue(
        modelTurn({
          reply: "You are second in line at Equipment Checkout.",
          blocks: ["status"],
          actions: [],
          suggestions: ["Leave my queue"],
        })
      )
    );

    const response = await post({ kind: "ask", message: "What's my status?", screen: "status" }, "u3");
    const data = (await response.json()).data;

    expect(response.status).toBe(200);
    expect(data.source).toBe("ai");
    expect(data.blocks[0].kind).toBe("status");
    expect(data.blocks[0].entries[0].position).toBe(2);
  });

  it("falls back to basic help on a 500 from Gemini", async () => {
    vi.stubEnv("GEMINI_API_KEY", "test-key");
    vi.stubGlobal(
      "fetch",
      vi.fn<typeof fetch>().mockResolvedValue(new Response(null, { status: 500 }))
    );

    const response = await post({ kind: "ask", message: "How long is the wait?", screen: "status" }, "u3");
    const data = (await response.json()).data;

    expect(response.status).toBe(200);
    expect(data.source).toBe("basic");
    expect(data.blocks[0].kind).toBe("status");
  });

  it("runs an action click without calling the model", async () => {
    const fetchModel = vi.fn<typeof fetch>();
    vi.stubGlobal("fetch", fetchModel);

    const response = await post(
      { kind: "action", action: { type: "leave", queueId: "q6" }, screen: "status" },
      "u3"
    );

    expect(response.status).toBe(200);
    expect(fetchModel).not.toHaveBeenCalled();
    expect((await repo.findEntry("e15"))?.status).toBe("CANCELLED");
  });

  it("keeps an action failure inside the reply", async () => {
    const body = { kind: "action", action: { type: "leave", queueId: "q6" }, screen: "status" };
    await post(body, "u3");
    const response = await post(body, "u3");
    const data = (await response.json()).data;

    expect(response.status).toBe(200);
    expect(data.blocks.some((block: { tone?: string }) => block.tone === "error")).toBe(true);
    expect(data.reply.length).toBeGreaterThan(0);
  });

  it("rate limits the seventh question", async () => {
    for (let index = 0; index < 6; index++) {
      expect((await post({ kind: "ask", message: "hello", screen: "dashboard" }, "u3")).status).toBe(200);
    }
    const response = await post({ kind: "ask", message: "hello", screen: "dashboard" }, "u3");
    expect(response.status).toBe(429);
    expect((await response.json()).error.code).toBe("RATE_LIMITED");
  });

  it("answers staff approvals for u2 and hides them from u3", async () => {
    await repo.insertEntry({
      entryId: "ap-route",
      userId: "u10",
      queueId: "q1",
      joinedAt: "2026-10-05T12:00:00",
      endedAt: null,
      status: "PENDING_APPROVAL",
      roleIds: [],
    });

    const staff = (await (await post({ kind: "ask", message: "What needs approval?", screen: "admin" }, "u2")).json()).data;
    expect(staff.blocks.some((block: { kind: string }) => block.kind === "approvals")).toBe(true);
    expect(JSON.stringify(staff.blocks)).toContain("Riley Student");

    const student = (await (await post({ kind: "ask", message: "What needs approval?", screen: "admin" }, "u3")).json()).data;
    expect(student.blocks.some((block: { kind: string }) => block.kind === "approvals")).toBe(false);
    expect(student.blocks.some((block: { text?: string }) => block.text?.includes("queue staff"))).toBe(true);
  });

  it("refuses a report download for a non-admin", async () => {
    const response = await post(
      {
        kind: "action",
        action: { type: "download_report", report: "summary", format: "csv" },
        screen: "reports",
      },
      "u3"
    );
    const data = (await response.json()).data;

    expect(response.status).toBe(200);
    expect(data.reply).toContain("not available");
    expect(data.blocks.some((block: { tone?: string }) => block.tone === "error")).toBe(true);
    expect(data.actions.some((action: { type: string }) => action.type === "download_report")).toBe(false);
  });

  it("rejects a non-object body and an unknown action type, and drops an unknown action field", async () => {
    const nonObject = await post([]);
    expect(nonObject.status).toBe(400);
    expect((await nonObject.json()).error.fields.body).toBeTruthy();

    const unknownType = await post({ kind: "action", action: { type: "explode" }, screen: "status" }, "u3");
    expect(unknownType.status).toBe(400);
    expect((await unknownType.json()).error.fields["action.type"]).toBeTruthy();

    const extra = await post(
      { kind: "action", action: { type: "go", screen: "dashboard", bogus: true }, screen: "status" },
      "u3"
    );
    const extraData = (await extra.json()).data;
    expect(extra.status).toBe(200);
    expect(extraData.source).toBe("action");
    expect(extraData.blocks[0].kind).toBe("status");
  });
});