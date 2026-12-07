import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST } from "@/app/api/me/queue-assistant/feedback/route";
import { createSession } from "./auth";
import { getDb } from "./db";
import { resetStore } from "./store";

async function headers(userId?: string): Promise<Record<string, string>> {
  const result: Record<string, string> = { "Content-Type": "application/json" };
  if (userId) result.Authorization = "Bearer " + (await createSession(userId));
  return result;
}

async function post(body: unknown, userId?: string): Promise<Response> {
  return POST(
    new Request("http://localhost/api/me/queue-assistant/feedback", {
      method: "POST",
      headers: await headers(userId),
      body: JSON.stringify(body),
    })
  );
}

const valid = {
  question: "What's my status?",
  answer: "You are #2 in line.",
  helpful: true,
  screen: "status",
};

beforeEach(async () => {
  await resetStore();
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("POST /api/me/queue-assistant/feedback", () => {
  it("requires sign-in", async () => {
    expect((await post(valid)).status).toBe(401);
  });

  it("requires a boolean helpful flag", async () => {
    const missing = await post({ ...valid, helpful: undefined }, "u3");
    expect(missing.status).toBe(400);
    expect((await missing.json()).error.fields.helpful).toBeTruthy();

    const wrong = await post({ ...valid, helpful: "yes" }, "u3");
    expect(wrong.status).toBe(400);
  });

  it("stores the feedback row", async () => {
    const response = await post(valid, "u3");
    expect(response.status).toBe(201);
    expect((await response.json()).data).toEqual({ saved: true });

    const row = (await getDb()
      .prepare("SELECT * FROM assistant_feedback WHERE user_id = ?")
      .get("u3")) as { question: string; answer: string; helpful: number; screen: string };
    expect(row.question).toBe(valid.question);
    expect(row.answer).toBe(valid.answer);
    expect(row.helpful).toBe(1);
    expect(row.screen).toBe("status");
  });
});