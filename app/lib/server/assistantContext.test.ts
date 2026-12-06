import { beforeEach, describe, expect, it } from "vitest";
import { buildAssistantContext } from "./assistant/context";
import { getDb } from "./db";
import * as repo from "./repo";
import { resetStore } from "./store";
import type { QueueEntry } from "./types";

async function user(userId: string) {
  return (await repo.findUserById(userId))!;
}

function pending(entryId: string, userId: string, joinedAt: string): QueueEntry {
  return { entryId, userId, queueId: "q1", joinedAt, endedAt: null, status: "PENDING_APPROVAL", roleIds: [] };
}

beforeEach(async () => {
  await resetStore();
});

describe("buildAssistantContext", () => {
  it("sends only the person's own facts and no contact details", async () => {
    const context = await buildAssistantContext(await user("u3"), "status");
    const json = JSON.stringify(context);

    expect(json).toContain("Sam Student");
    expect(json).not.toContain("@");
    expect(json).not.toContain("sam@example.com");
    expect(json).not.toContain("u3");
    expect(context.notifications).toHaveLength(4);
    expect(context.unreadCount).toBe(2);
    expect(context.openQueues[0].index).toBe(0);
    expect(context.openQueues.every((queue, index) => queue.index === index)).toBe(true);
  });

  it("caps long queue names at 200 characters", async () => {
    // The table rejects names over 100 today; skip that check to exercise the context clamp.
    await getDb().prepare("PRAGMA ignore_check_constraints = ON").run();
    await repo.updateQueue("q6", { name: "x".repeat(300) });
    const context = await buildAssistantContext(await user("u3"), "status");
    const queue = context.openQueues.find((item) => item.queueId === "q6")!;

    expect(queue.name).toHaveLength(200);
  });

  it("hides approvals from a user without the approve permission", async () => {
    await repo.insertEntry(pending("ap1", "u10", "2026-10-05T12:00:00"));
    await repo.updateAdminLinePermissions("u2", "q1", { canApproveEntries: false });

    const context = await buildAssistantContext(await user("u2"), "admin");

    expect(context.canManage).toBe(true);
    expect(context.user.canManage).toBe(true);
    expect(context.approvals).toEqual([]);
  });

  it("shows approvals to the owner and caps them", async () => {
    const people = ["u2", "u3", "u4", "u5", "u7", "u8", "u9", "u10", "u1", "u6"];
    for (const [index, userId] of people.entries()) {
      const entry = pending(`ap${index}`, userId, `2026-10-05T12:0${index}:00`);
      await repo.insertEntry({ ...entry, queueId: "q3" });
    }

    const context = await buildAssistantContext(await user("u1"), "admin");

    expect(context.approvals).toHaveLength(8);
    expect(context.approvals[0]).toMatchObject({ index: 0, personName: "Adam Admin", queueName: "IT Help Desk" });
    expect(context.approvals.every((approval, index) => approval.index === index)).toBe(true);
  });

  it("returns empty arrays for an account with no entries", async () => {
    const context = await buildAssistantContext(await user("u6"), "dashboard");

    expect(context.entry).toBeNull();
    expect(context.activeEntries).toEqual([]);
    expect(context.notifications).toEqual([]);
    expect(context.history).toEqual([]);
    expect(context.approvals).toEqual([]);
  });

  it("marks report access only for reportable queues", async () => {
    expect((await buildAssistantContext(await user("u3"), "reports")).canReport).toBe(false);
    expect((await buildAssistantContext(await user("u2"), "reports")).canReport).toBe(true);
  });

  it("carries phone presence but never the number", async () => {
    await repo.updateProfile("u3", { phone: "555-0100" });
    const context = await buildAssistantContext(await user("u3"), "profile");

    expect(context.user.hasPhone).toBe(true);
    expect(JSON.stringify(context)).not.toContain("555-0100");
  });

  it("picks the highlighted entry and keeps every active entry", async () => {
    const context = await buildAssistantContext(await user("u3"), "status", "q6");

    expect(context.entry?.queueId).toBe("q6");
    expect(context.activeEntries.map((entry) => entry.queueId).sort()).toEqual(["q1", "q6"]);
  });

  it("ignores a highlighted queue that is not active", async () => {
    const context = await buildAssistantContext(await user("u3"), "status", "q3");

    expect(context.entry?.queueId).toBe("q6");
  });
});