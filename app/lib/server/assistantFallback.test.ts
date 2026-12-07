import { beforeEach, describe, expect, it } from "vitest";
import { ASSISTANT_CONTEXT_SCREENS } from "@/app/lib/assistantTypes";
import { buildAssistantContext, type AssistantContext } from "./assistant/context";
import { fallbackTurn } from "./assistant/fallback";
import * as repo from "./repo";
import { resetStore } from "./store";

async function contextFor(userId: string, screen: AssistantContext["screen"] = "status") {
  return buildAssistantContext((await repo.findUserById(userId))!, screen);
}

beforeEach(async () => {
  await resetStore();
});

describe("fallbackTurn", () => {
  it("answers status from live data, not canned copy", async () => {
    const context = await contextFor("u3");

    const turn = fallbackTurn("what is my status?", context);

    expect(turn.blocks).toEqual(["status"]);
    expect(turn.reply).toContain("#2");
    expect(turn.reply).toContain("Equipment Checkout");
    expect(turn.reply).toContain("waiting in line");
    expect(turn.reply).toContain("also waiting in 1 more queue");
    expect(turn.reply.startsWith(context.entry!.queueName)).toBe(true);
  });

  it("keeps the status reply to two sentences with many entries", async () => {
    for (const queueId of ["q4", "q5", "q7"]) {
      await repo.insertEntry({
        entryId: `e-extra-${queueId}`,
        userId: "u3",
        queueId,
        joinedAt: "2026-10-05T12:00:00",
        endedAt: null,
        status: "WAITING",
        roleIds: [],
      });
    }
    const context = await contextFor("u3");

    const turn = fallbackTurn("what is my status?", context);

    expect(context.activeEntries).toHaveLength(5);
    expect(turn.reply.startsWith(context.entry!.queueName)).toBe(true);
    expect(turn.reply).toContain("also waiting in 4 more queues");
    expect(turn.reply.match(/\. /g)).toHaveLength(1);
  });

  it("returns sorted queue cards without joining for 'which queue is shortest'", async () => {
    const context = await contextFor("u3");

    const turn = fallbackTurn("which queue is shortest?", context);

    expect(turn.blocks).toEqual(["queues"]);
    expect(turn.actions).toEqual([]);
    expect(turn.reply).toContain("shortest");
  });

  it("joins only the shortest queue for 'join the shortest queue'", async () => {
    const context = await contextFor("u3");
    const joined = new Set(context.activeEntries.map((entry) => entry.queueId));
    const target = context.openQueues
      .filter((queue) => queue.isOpen && !queue.isFull && !joined.has(queue.queueId))
      .reduce((best, queue) => (queue.waitMinutes < best.waitMinutes ? queue : best));

    const turn = fallbackTurn("join the shortest queue", context);

    expect(turn.actions).toEqual([{ type: "join", queueIndex: target.index }]);
    expect(turn.reply).toContain(target.name);
  });

  it("joins the shortest queue even when the list is unsorted", async () => {
    const context = await contextFor("u3");
    const shuffled = [...context.openQueues].reverse();
    shuffled.push(shuffled.shift()!);
    const joined = new Set(context.activeEntries.map((entry) => entry.queueId));
    const quickest = shuffled
      .filter((queue) => queue.isOpen && !queue.isFull && !joined.has(queue.queueId))
      .reduce((best, queue) => (queue.waitMinutes < best.waitMinutes ? queue : best));

    const turn = fallbackTurn("join the shortest queue", { ...context, openQueues: shuffled });

    expect(turn.actions).toEqual([{ type: "join", queueIndex: quickest.index }]);
    expect(turn.reply).toContain(quickest.name);
  });

  it("skips a queue the person is already waiting in", async () => {
    const context = await contextFor("u3");
    const joined = new Set(context.activeEntries.map((entry) => entry.queueId));
    const quickest = context.openQueues
      .filter((queue) => queue.isOpen && !queue.isFull)
      .reduce((best, queue) => (queue.waitMinutes < best.waitMinutes ? queue : best));
    const next = context.openQueues
      .filter((queue) => queue.isOpen && !queue.isFull && queue.queueId !== quickest.queueId)
      .reduce((best, queue) => (queue.waitMinutes < best.waitMinutes ? queue : best));

    const turn = fallbackTurn("join the shortest queue", {
      ...context,
      activeEntries: [...context.activeEntries, { ...context.activeEntries[0], queueId: quickest.queueId }],
    });

    expect(joined.size).toBeGreaterThan(0);
    expect(turn.actions).toEqual([{ type: "join", queueIndex: next.index }]);
  });

  it("says the person is already in every available queue", async () => {
    const context = await contextFor("u3");
    const available = context.openQueues.filter((queue) => queue.isOpen && !queue.isFull);
    const entries = available.map((queue, index) => ({
      ...context.activeEntries[0],
      queueId: queue.queueId,
      queueName: queue.name,
      position: index + 1,
    }));

    const turn = fallbackTurn("join the shortest queue", {
      ...context,
      activeEntries: entries,
      entry: entries[0],
    });

    expect(available.length).toBeGreaterThan(0);
    expect(turn.actions).toEqual([]);
    expect(turn.reply).toBe("You are already in every available queue.");
  });

  it("says no queue is open for joining when every open queue is full", async () => {
    const context = await contextFor("u3");
    const full = { ...context, openQueues: context.openQueues.map((queue) => ({ ...queue, isFull: true })) };

    const asked = fallbackTurn("which queue is shortest?", full);
    const imperative = fallbackTurn("join the shortest queue", full);

    expect(asked.blocks).toEqual(["queues"]);
    expect(asked.actions).toEqual([]);
    expect(asked.reply).toBe("No queue is open for joining right now.");
    expect(imperative.actions).toEqual([]);
    expect(imperative.reply).toBe("No queue is open for joining right now.");
  });

  it("offers leave only when the person asks to leave and is in an entry", async () => {
    const withEntry = await contextFor("u3");
    const leave = fallbackTurn("leave my queue", withEntry);
    const queueIndex = withEntry.openQueues.find((queue) => queue.queueId === withEntry.entry!.queueId)!.index;

    expect(leave.actions).toEqual([{ type: "leave", queueIndex }]);

    const withoutEntry = await contextFor("u6");
    expect(fallbackTurn("leave my queue", withoutEntry).actions).toEqual([]);
    expect(fallbackTurn("leave my queue", withoutEntry).reply).toContain("not in a queue");
  });

  it("does not claim an action for a pure leave question", async () => {
    const context = await contextFor("u3");

    const turn = fallbackTurn("how do I leave?", context);

    expect(turn.blocks).toEqual(["status"]);
    expect(turn.actions).toEqual([]);
    expect(turn.reply).toContain("Queue status");
  });

  it("warns when the entry's queue is missing from the list", async () => {
    const context = await contextFor("u3");
    const stripped = {
      ...context,
      openQueues: context.openQueues.filter((queue) => queue.queueId !== context.entry!.queueId),
    };

    const turn = fallbackTurn("leave my queue", stripped);

    expect(turn.blocks).toEqual(["status"]);
    expect(turn.actions).toEqual([]);
    expect(turn.reply).toContain("not in the current list");
  });

  it("answers 'what did I miss' with unread notifications and no mark-read action", async () => {
    const context = await contextFor("u3");

    const turn = fallbackTurn("what did I miss?", context);

    expect(turn.blocks).toEqual(["notifications"]);
    expect(turn.actions).toEqual([]);
    expect(turn.reply).toContain("2");
  });

  it("marks read only for 'mark all as read'", async () => {
    const context = await contextFor("u3");

    const turn = fallbackTurn("mark all as read", context);

    expect(turn.actions).toEqual([{ type: "mark_read_all" }]);
    expect(turn.blocks).toEqual(["notifications"]);
  });

  it("offers reports to an organization owner with no queues", async () => {
    await repo.insertOrganization({
      orgId: "o-empty",
      ownerId: "u3",
      name: "Empty Org",
      totalCapacityLimit: 100,
      createdAt: "2026-10-01T00:00:00",
    });
    const context = await contextFor("u3", "reports");

    const turn = fallbackTurn("download a usage summary as CSV", context);

    expect(turn.blocks).toEqual(["reports"]);
    expect(turn.actions).toEqual([{ type: "download_report", report: "summary", format: "csv" }]);
    expect(turn.reply).not.toContain("available to");
  });

  it("offers a download for 'download a usage summary as CSV'", async () => {
    const admin = await contextFor("u2", "reports");
    const turn = fallbackTurn("download a usage summary as CSV", admin);

    expect(turn.actions).toEqual([{ type: "download_report", report: "summary", format: "csv" }]);

    const denied = await contextFor("u3", "reports");
    expect(denied.canReport).toBe(false);
    expect(fallbackTurn("download a report", denied).actions).toEqual([]);
    expect(fallbackTurn("download a report", denied).reply).toContain("owner");
  });

  it("produces every screen's fallback without throwing", async () => {
    for (const screen of ASSISTANT_CONTEXT_SCREENS) {
      const context = await contextFor("u3", screen);
      const turn = fallbackTurn("what now?", context);

      expect(turn.blocks.length).toBeGreaterThan(0);
      expect(turn.suggestions.length).toBeGreaterThanOrEqual(3);
    }
  });

  it("gives an empty status card for a new account", async () => {
    const context = await contextFor("u6");

    const turn = fallbackTurn("what is my status?", context);

    expect(context.activeEntries).toEqual([]);
    expect(turn.blocks).toEqual(["status"]);
    expect(turn.reply).toBe("You are not in a queue right now.");
  });

  it("never invents a queue name", async () => {
    const context: AssistantContext = { ...(await contextFor("u6")), openQueues: [] };

    const turn = fallbackTurn("which queue is shortest?", context);

    expect(turn.reply).toBe("No queue is open for joining right now.");
    expect(turn.blocks).toEqual(["queues"]);
  });

  it("approves a named pending person with the matching approval index", async () => {
    await repo.insertEntry({
      entryId: "ap-riley",
      userId: "u10",
      queueId: "q1",
      joinedAt: "2026-10-05T12:00:00",
      endedAt: null,
      status: "PENDING_APPROVAL",
      roleIds: [],
    });
    const context = await contextFor("u1", "admin");
    const approval = context.approvals.find((item) => item.personName === "Riley Student")!;

    const turn = fallbackTurn("approve Riley Student", context);

    expect(turn.actions).toEqual([{ type: "approve", approvalIndex: approval.index }]);
  });

  it("answers 'how do I approve someone' with the card, not an action", async () => {
    const context = await contextFor("u1", "admin");

    const turn = fallbackTurn("how do I approve someone?", context);

    expect(turn.blocks).toEqual(["approvals"]);
    expect(turn.actions).toEqual([]);
  });

  it("approves the first pending person", async () => {
    await repo.insertEntry({
      entryId: "ap-first",
      userId: "u10",
      queueId: "q1",
      joinedAt: "2026-10-05T12:00:00",
      endedAt: null,
      status: "PENDING_APPROVAL",
      roleIds: [],
    });
    const context = await contextFor("u1", "admin");

    const turn = fallbackTurn("approve the first", context);

    expect(turn.actions).toEqual([{ type: "approve", approvalIndex: 0 }]);
  });

  it("declines a named pending person", async () => {
    await repo.insertEntry({
      entryId: "ap-decline",
      userId: "u10",
      queueId: "q1",
      joinedAt: "2026-10-05T12:00:00",
      endedAt: null,
      status: "PENDING_APPROVAL",
      roleIds: [],
    });
    const context = await contextFor("u1", "admin");
    const approval = context.approvals.find((item) => item.personName === "Riley Student")!;

    const turn = fallbackTurn("decline Riley Student", context);

    expect(turn.actions).toEqual([{ type: "decline", approvalIndex: approval.index }]);
  });

  it("does not act when a manager has no pending approvals", async () => {
    const context = await contextFor("u1", "admin");
    expect(context.approvals).toEqual([]);

    const turn = fallbackTurn("approve the first", context);

    expect(turn.actions).toEqual([]);
    expect(turn.blocks).toEqual(["approvals"]);
  });

  it("explains approvals to a non-manager without an action", async () => {
    const context = await contextFor("u3", "admin");

    const turn = fallbackTurn("what needs approval?", context);

    expect(turn.blocks).toEqual(["approvals"]);
    expect(turn.actions).toEqual([]);
    expect(turn.reply).toContain("owner");
  });

  it("always returns at least three suggestions", async () => {
    const context = await contextFor("u6");

    expect(fallbackTurn("something unrelated", context).suggestions.length).toBeGreaterThanOrEqual(3);
  });

  it("uses the current screen for a 'what now' follow-up", async () => {
    const cases: [AssistantContext["screen"], string][] = [
      ["status", "status"],
      ["join", "queues"],
      ["notifications", "notifications"],
      ["history", "history"],
      ["profile", "profile"],
    ];
    for (const [screen, block] of cases) {
      const turn = fallbackTurn("what now?", await contextFor("u3", screen));
      expect(turn.blocks).toEqual([block]);
    }
  });

  it("uses help text with status and queues for an unclear message with no entry", async () => {
    const context = await contextFor("u6");

    const turn = fallbackTurn("hello there", context);

    expect(turn.blocks).toEqual(["status", "queues"]);
    expect(turn.actions).toEqual([]);
    expect(turn.reply).toContain("Which screen");
  });
});