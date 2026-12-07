import { beforeEach, describe, expect, it } from "vitest";
import { buildAssistantContext } from "./assistant/context";
import { buildBlocks, buildNotices } from "./assistant/blocks";
import type { ActionOutcome } from "./assistant/actions";
import * as repo from "./repo";
import { TITLES } from "./reportService";
import { resetStore } from "./store";
import type { QueueEntry } from "./types";

const user = async (userId: string) => (await repo.findUserById(userId))!;

function pending(entryId: string, userId: string, joinedAt: string): QueueEntry {
  return {
    entryId,
    userId,
    queueId: "q1",
    joinedAt,
    endedAt: null,
    status: "PENDING_APPROVAL",
    roleIds: [],
  };
}

function history(entryId: string, endedAt: string): QueueEntry {
  return {
    entryId,
    userId: "u3",
    queueId: "q1",
    joinedAt: endedAt,
    endedAt,
    status: "COMPLETED",
    roleIds: [],
  };
}

beforeEach(async () => {
  await resetStore();
});

describe("buildBlocks", () => {
  it("builds a status card from the person's entries", async () => {
    const context = await buildAssistantContext(await user("u3"), "status");

    const blocks = buildBlocks(["status", "status"], context);

    expect(blocks).toHaveLength(1);
    expect(blocks[0]).toMatchObject({ kind: "status" });
    if (blocks[0].kind !== "status") throw new Error("expected a status block");
    expect(blocks[0].entries[0]).toMatchObject({
      queueName: "Equipment Checkout",
      position: 2,
    });
    expect(buildBlocks(["bogus" as never], context)).toEqual([
      { kind: "notice", tone: "info", text: "No card available." },
    ]);
  });

  it("builds sorted queue cards and marks full queues", async () => {
    await repo.updateQueue("q1", { maxCapacity: 5 });
    const context = await buildAssistantContext(await user("u3"), "join");

    const blocks = buildBlocks(["queues"], context);

    if (blocks[0].kind !== "queues") throw new Error("expected a queues block");
    const items = blocks[0].items;
    expect(items[0].isOpen).toBe(true);
    expect(items[0].isFull).toBe(false);
    expect(items.at(-1)?.queueId).toBe("q7"); // closed queues sort last
    expect(items.find((item) => item.queueId === "q1")?.isFull).toBe(true);
    const waits = items.filter((item) => item.isOpen && !item.isFull).map((item) => item.waitMinutes);
    expect(waits).toEqual([...waits].sort((a, b) => a - b));
  });

  it("builds an empty status card for an account with no entries", async () => {
    const context = await buildAssistantContext(await user("u6"), "dashboard");

    expect(buildBlocks(["status"], context)).toEqual([{ kind: "status", entries: [] }]);

    const outcomes: ActionOutcome[] = [
      { action: { type: "mark_read_all" }, ok: true, message: "Marked every alert as read." },
      { action: { type: "leave", queueId: "q5" }, ok: false, message: "You are not in this queue." },
    ];
    expect(buildNotices(outcomes)).toEqual([
      { kind: "notice", tone: "success", text: "Marked every alert as read." },
      { kind: "notice", tone: "error", text: "You are not in this queue." },
    ]);
  });

  it("never includes another person's entry", async () => {
    await repo.insertEntry({
      entryId: "e-u6-own",
      userId: "u6",
      queueId: "q5",
      joinedAt: "2026-10-05T12:00:00",
      endedAt: null,
      status: "WAITING",
      roleIds: [],
    });
    const context = await buildAssistantContext(await user("u6"), "status");

    const blocks = buildBlocks(["status"], context);

    if (blocks[0].kind !== "status") throw new Error("expected a status block");
    expect(context.activeEntries).toHaveLength(1);
    expect(blocks[0].entries.map((entry) => entry.queueId)).toEqual(["q5"]);
  });

  it("caps notifications, history and approvals", async () => {
    for (let index = 0; index < 5; index += 1) {
      await repo.insertNotification({
        notificationId: `n-extra-${index}`,
        userId: "u3",
        entryId: null,
        type: index % 2 ? "STATUS_CHANGE" : "QUEUE_UPDATE",
        message: `extra ${index}`,
        isRead: false,
        createdAt: `2026-10-06T1${index}:00:00`,
      });
    }
    for (let index = 0; index < 2; index += 1) {
      await repo.insertEntry(history(`h-extra-${index}`, `2026-10-2${index}T10:00:00`));
    }
    const people = ["u1", "u2", "u3", "u4", "u5", "u6", "u7", "u8", "u9", "u10"];
    for (const [index, userId] of people.entries()) {
      const entry = pending(`ap-${index}`, userId, `2026-10-05T13:0${index}:00`);
      await repo.insertEntry({ ...entry, queueId: "q3" });
    }
    const personContext = await buildAssistantContext(await user("u3"), "notifications");
    const ownerContext = await buildAssistantContext(await user("u1"), "admin");

    const blocks = buildBlocks(["notifications", "history", "approvals"], {
      ...personContext,
      approvals: ownerContext.approvals,
      canManage: true,
    });

    const [notifications, historyBlock, approvals] = blocks;
    if (notifications.kind !== "notifications") throw new Error("expected a notifications block");
    if (historyBlock.kind !== "history") throw new Error("expected a history block");
    if (approvals.kind !== "approvals") throw new Error("expected an approvals block");
    expect(notifications.items).toHaveLength(6);
    expect(notifications.unreadCount).toBe(personContext.unreadCount);
    expect(notifications.items.every((item) => item.type === item.type.toLowerCase())).toBe(true);
    expect(historyBlock.items).toHaveLength(4);
    expect(approvals.items).toHaveLength(8);
  });

  it("renders the report card for an organization owner with no queues", async () => {
    await repo.insertOrganization({
      orgId: "o-empty",
      ownerId: "u3",
      name: "Empty Org",
      totalCapacityLimit: 100,
      createdAt: "2026-10-01T00:00:00",
    });
    const context = await buildAssistantContext(await user("u3"), "reports");

    const blocks = buildBlocks(["reports"], context);

    if (blocks[0].kind !== "reports") throw new Error("expected a reports block");
    expect(blocks[0].items.map((item) => item.report)).toEqual([
      "summary",
      "queues",
      "users",
      "history",
    ]);
  });

  it("renders report types only with access, else an explanation notice", async () => {
    const adminContext = await buildAssistantContext(await user("u2"), "reports");
    const personContext = await buildAssistantContext(await user("u3"), "reports");

    const adminBlocks = buildBlocks(["reports"], adminContext);
    const personBlocks = buildBlocks(["reports"], personContext);

    if (adminBlocks[0].kind !== "reports") throw new Error("expected a reports block");
    expect(adminBlocks[0].items.map((item) => item.report)).toEqual([
      "summary",
      "queues",
      "users",
      "history",
    ]);
    expect(adminBlocks[0].items).toEqual(
      adminContext.reportTypes.map((report) => ({
        report,
        label: TITLES[report].title,
        description: TITLES[report].description,
      }))
    );
    expect(TITLES.users.title).toBe("Users and their queue participation");
    expect(personBlocks).toEqual([
      {
        kind: "notice",
        tone: "info",
        text: "Reports is available to queue admins and organization owners.",
      },
    ]);
    expect(buildBlocks(["approvals"], personContext)).toEqual([
      { kind: "notice", tone: "info", text: "Approvals are for queue staff." },
    ]);
  });

  it("renders profile without email or phone value", async () => {
    await repo.updateProfile("u3", { phone: "555-0100" });
    const context = await buildAssistantContext(await user("u3"), "profile");

    const blocks = buildBlocks(["profile"], context);

    expect(blocks).toEqual([
      { kind: "profile", name: "Sam Student", role: "USER", provider: "GENERAL", hasPhone: true },
    ]);
    const json = JSON.stringify(blocks);
    expect(json).not.toContain("sam@example.com");
    expect(json).not.toContain("555-0100");
  });
});