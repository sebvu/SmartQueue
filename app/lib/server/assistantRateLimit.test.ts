import { beforeEach, describe, expect, it, vi } from "vitest";
import { assertAssistantQuota, recordAssistantTurn } from "./assistant/rateLimit";
import { resetStore } from "./store";

beforeEach(async () => { await resetStore(); vi.useRealTimers(); });

describe("assistant quota", () => {
  it("allows six questions in a minute and refuses the seventh", async () => {
    for (let i = 0; i < 6; i++) { await assertAssistantQuota("u3"); await recordAssistantTurn("u3"); }
    await expect(assertAssistantQuota("u3")).rejects.toMatchObject({ status: 429, code: "RATE_LIMITED" });
  });

  it("separates users and lets an old minute expire", async () => {
    vi.useFakeTimers(); vi.setSystemTime(new Date("2026-12-06T10:00:00Z"));
    for (let i = 0; i < 6; i++) { await assertAssistantQuota("u3"); await recordAssistantTurn("u3"); }
    await expect(assertAssistantQuota("u2")).resolves.toBeUndefined();
    vi.setSystemTime(new Date("2026-12-06T10:01:01Z"));
    await expect(assertAssistantQuota("u3")).resolves.toBeUndefined();
  });

  it("refuses an account after 150 in a day", async () => {
    vi.useFakeTimers(); vi.setSystemTime(new Date("2026-12-06T10:00:00Z"));
    const { getDb } = await import("./db");
    for (let i = 0; i < 150; i++) {
      await getDb().prepare("INSERT INTO assistant_turn (turn_id, user_id, created_at) VALUES (?, ?, ?)")
        .run(`t${i}`, "u3", new Date(Date.now() - (i + 1) * 9 * 60_000).toISOString());
    }
    await expect(assertAssistantQuota("u3")).rejects.toMatchObject({ status: 429 });
  });
});