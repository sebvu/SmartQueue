import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { REPORT_TYPES } from "@/app/lib/assistantTypes";
import { buildAssistantContext } from "./assistant/context";
import { getDb } from "./db";
import * as myEntries from "./myEntriesService";
import * as notificationService from "./notificationService";
import * as queueUserService from "./queueUserService";
import * as repo from "./repo";
import { resetStore } from "./store";
import type { AppNotification, Queue, QueueEntry } from "./types";

async function user(userId: string) {
  return (await repo.findUserById(userId))!;
}

function pending(entryId: string, userId: string, joinedAt: string): QueueEntry {
  return { entryId, userId, queueId: "q1", joinedAt, endedAt: null, status: "PENDING_APPROVAL", roleIds: [] };
}

beforeEach(async () => {
  await resetStore();
});

afterEach(() => {
  vi.restoreAllMocks();
});

function queue(queueId: string): Queue {
  return {
    queueId,
    serviceId: `s-${queueId}`,
    orgId: "o1",
    name: `Queue ${queueId}`,
    description: "",
    expectedDurationMinutes: 5,
    priorityLevel: "LOW",
    isActive: true,
    isOpen: true,
    maxCapacity: 20,
    createdAt: "2026-10-01T00:00:00",
  };
}

async function emptyOrg(ownerId: string): Promise<void> {
  await repo.insertOrganization({
    orgId: "o-empty",
    ownerId,
    name: "Empty Org",
    totalCapacityLimit: 100,
    createdAt: "2026-10-01T00:00:00",
  });
}

function history(entryId: string, endedAt: string): QueueEntry {
  return {
    entryId,
    userId: "u3",
    queueId: "q2",
    joinedAt: endedAt,
    endedAt,
    status: "COMPLETED",
    roleIds: [],
  };
}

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

  it("keeps a full 100-character queue name without relaxing constraints", async () => {
    // 100 is the schema ceiling, so this passes with checks on and proves the clamp is not lossy.
    const name = "y".repeat(100);
    await repo.updateQueue("q6", { name });
    const context = await buildAssistantContext(await user("u3"), "status");
    const queue = context.openQueues.find((item) => item.queueId === "q6")!;

    expect(queue.name).toBe(name);
  });

  it("caps long queue names at 200 characters", async () => {
    // The table rejects names over 100 today; skip that check to exercise the context clamp.
    await getDb().prepare("PRAGMA ignore_check_constraints = ON").run();
    try {
      await repo.updateQueue("q6", { name: "x".repeat(300) });
      const context = await buildAssistantContext(await user("u3"), "status");
      const queue = context.openQueues.find((item) => item.queueId === "q6")!;

      expect(queue.name).toHaveLength(200);
    } finally {
      await getDb().prepare("PRAGMA ignore_check_constraints = OFF").run();
    }
  });

  it("caps descriptions at 300 characters, independently of names", async () => {
    await repo.updateQueue("q6", { description: "d".repeat(400) });
    const context = await buildAssistantContext(await user("u3"), "status");
    const queue = context.openQueues.find((item) => item.queueId === "q6")!;

    expect(queue.description).toHaveLength(300);
  });

  it("keeps the newest notifications when the service returns oldest-first", async () => {
    for (const hour of [12, 13, 14, 15]) {
      await repo.insertNotification({
        notificationId: `n2${hour}`,
        userId: "u3",
        entryId: null,
        type: "QUEUE_UPDATE",
        message: `newer ${hour}`,
        isRead: false,
        createdAt: `2026-10-06T${hour}:00:00`,
      });
    }
    const real = notificationService.listNotifications;
    vi.spyOn(notificationService, "listNotifications").mockImplementation(async (userId) =>
      (await real(userId)).reverse()
    );

    const context = await buildAssistantContext(await user("u3"), "status");

    expect(context.notifications).toHaveLength(6);
    expect(context.notifications[0].createdAt).toBe("2026-10-06T15:00:00");
    expect(context.notifications.map((notification) => notification.createdAt)).not.toContain(
      "2026-09-28T13:35:00"
    );
  });

  it("keeps the newest history when the service returns oldest-first", async () => {
    await repo.insertEntry(history("h1", "2026-10-10T10:00:00"));
    await repo.insertEntry(history("h2", "2026-10-11T10:00:00"));
    await repo.insertEntry(history("h3", "2026-10-12T10:00:00"));
    const real = myEntries.getMyHistory;
    vi.spyOn(myEntries, "getMyHistory").mockImplementation(async (userId) => (await real(userId)).reverse());

    const context = await buildAssistantContext(await user("u3"), "history");

    expect(context.history).toHaveLength(4);
    expect(context.history[0].endedAt).toBe("2026-10-12T10:00:00");
    expect(context.history.map((item) => item.endedAt)).not.toContain("2026-09-21T09:45:00");
  });

  it("keeps approvals for a deactivated queue", async () => {
    await repo.insertEntry({ ...pending("ap-inactive", "u10", "2026-10-05T12:00:00"), queueId: "q3" });

    const context = await buildAssistantContext(await user("u1"), "admin");

    expect(context.approvals.map((approval) => approval.queueId)).toContain("q3");
  });

  it("hides approvals from a user without the approve permission", async () => {
    await repo.insertEntry(pending("ap1", "u10", "2026-10-05T12:00:00"));
    await repo.updateAdminLinePermissions("u2", "q1", { canApproveEntries: false });

    const context = await buildAssistantContext(await user("u2"), "admin");

    expect(context.canManage).toBe(true);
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

  it("marks report access for organization owners and queue admins", async () => {
    expect((await buildAssistantContext(await user("u3"), "reports")).canReport).toBe(false);
    expect((await buildAssistantContext(await user("u2"), "reports")).canReport).toBe(true);
  });

  it("gives report access to a new organization owner with no queues", async () => {
    await emptyOrg("u3");

    const context = await buildAssistantContext(await user("u3"), "reports");

    expect(context.canReport).toBe(true);
    expect(context.reportTypes).toEqual([...REPORT_TYPES]);
  });

  it("reads the full queue list once per context", async () => {
    const spy = vi.spyOn(repo, "listQueues");

    await buildAssistantContext(await user("u1"), "admin");

    expect(spy).toHaveBeenCalledTimes(1);
  });

  it("takes queue stats once per visible queue", async () => {
    const queues = await repo.listQueues();
    const active = queues.filter((queue) => queue.isActive).length;
    const spy = vi.spyOn(queueUserService, "withStats");

    await buildAssistantContext(await user("u1"), "admin");

    expect(spy).toHaveBeenCalledTimes(active);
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

  it("does not duplicate a queue that is both an own entry and an active queue", async () => {
    const context = await buildAssistantContext(await user("u3"), "status");

    for (const queueId of ["q1", "q6"]) {
      expect(context.openQueues.filter((queue) => queue.queueId === queueId)).toHaveLength(1);
    }
  });

  it("keeps an own inactive queue first", async () => {
    await repo.insertEntry({
      entryId: "e-inactive-own",
      userId: "u3",
      queueId: "q3",
      joinedAt: "2026-10-05T12:00:00",
      endedAt: null,
      status: "WAITING",
      roleIds: [],
    });

    const context = await buildAssistantContext(await user("u3"), "status");

    expect(context.openQueues[0].queueId).toBe("q3");
  });

  it("keeps every own queue when the queue list overflows its cap", async () => {
    for (let index = 0; index < 8; index += 1) {
      await repo.insertQueue(queue(`qsa${index}`));
    }

    const context = await buildAssistantContext(await user("u3"), "status");

    expect(context.openQueues).toHaveLength(12);
    expect(context.openQueues.map((item) => item.queueId)).toEqual(
      expect.arrayContaining(["q1", "q6"])
    );
  });

  it("caps approvals across more than one queue", async () => {
    for (const [index, userId] of ["u1", "u2", "u6", "u7", "u10"].entries()) {
      await repo.insertEntry(pending(`ap-q1-${index}`, userId, `2026-10-05T12:0${index}:00`));
    }
    for (const [index, userId] of ["u2", "u4", "u5", "u8", "u9"].entries()) {
      const entry = pending(`ap-q3-${index}`, userId, `2026-10-05T13:0${index}:00`);
      await repo.insertEntry({ ...entry, queueId: "q3" });
    }

    const context = await buildAssistantContext(await user("u1"), "admin");

    expect(context.approvals).toHaveLength(8);
    expect(context.approvals.map((approval) => approval.queueId)).toEqual(
      expect.arrayContaining(["q1", "q3"])
    );
  });

  it("shows approvals to an admin with the approve permission", async () => {
    await repo.insertEntry({ ...pending("ap-admin", "u1", "2026-10-05T12:00:00"), queueId: "q1" });

    const context = await buildAssistantContext(await user("u2"), "admin");

    expect(context.approvals.map((approval) => approval.queueId)).toContain("q1");
  });

  it("clamps bounded string fields to a short limit", async () => {
    await getDb().prepare("PRAGMA ignore_check_constraints = ON").run();
    try {
      await getDb()
        .prepare("UPDATE user_credentials SET auth_provider = ? WHERE user_id = 'u3'")
        .run("p".repeat(50));
    } finally {
      await getDb().prepare("PRAGMA ignore_check_constraints = OFF").run();
    }
    vi.spyOn(notificationService, "listNotifications").mockResolvedValue([
      {
        notificationId: "n-long",
        userId: "u3",
        entryId: null,
        type: "x".repeat(50) as AppNotification["type"],
        message: "hello",
        isRead: false,
        createdAt: "2026-10-06T00:00:00",
      },
    ]);
    vi.spyOn(myEntries, "getMyHistory").mockResolvedValue([
      {
        entry: history("h-long", "2026-10-06T00:00:00"),
        queue: null,
        outcome: "y".repeat(50) as never,
      },
    ]);

    const context = await buildAssistantContext(await user("u3"), "status");

    expect(context.user.provider).toHaveLength(32);
    expect(context.notifications[0].type).toHaveLength(32);
    expect(context.history[0].outcome).toHaveLength(32);
  });
});