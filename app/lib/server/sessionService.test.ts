import { beforeEach, describe, it, expect } from "vitest";
import * as repo from "./repo";
import { buildSession } from "./sessionService";
import { resetStore, generateId } from "./store";

beforeEach(async () => {
  await resetStore();
});

describe("sessionService", () => {
  it("composes identity, profile, entries, unread count, and affiliations", async () => {
    const snap = await buildSession("u3");
    expect(snap.user.email).toBe("sam@example.com");
    expect(snap.profile.fullName).toBe("Sam Student");
    expect(snap.activeEntries.every((e) => e.entry.userId === "u3")).toBe(true);
    expect(snap.unreadCount).toBeGreaterThan(0);
    expect(snap.canManage).toBe(false);
    expect(snap.organizations).toEqual([]);
  });

  it("reports management only for owned orgs and administered queues", async () => {
    const owner = await buildSession("u1");
    expect(owner.canManage).toBe(true);
    expect(owner.organizations[0]).toMatchObject({ orgId: "o1", role: "OWNER" });
    const admin = await buildSession("u2");
    expect(admin.canManage).toBe(true);
    expect(admin.organizations.every((o) => o.role === "ADMIN")).toBe(true);
    expect(admin.organizations.flatMap((o) => o.adminQueueIds).sort()).toEqual(["q1", "q2", "q4"]);
  });

  it("keeps one entry per org when the owner also administers one of its queues", async () => {
    await repo.insertAdminPermission({
      permissionId: generateId(),
      userId: "u1",
      queueId: "q1",
      canApproveEntries: true,
      canAssignRoles: true,
      canCreateRoles: false,
      canCreateLinks: false,
      canOverrideMessages: false,
    });

    expect((await buildSession("u1")).organizations).toEqual([
      { orgId: "o1", name: "University Student Services", role: "OWNER", adminQueueIds: ["q1"] },
    ]);
  });

  it("orders entries by serving, next in line, position, then join time, with nulls last", async () => {
    const joined = "2026-10-06T";
    const rows = [
      { queueId: "q1", status: "SERVING", at: "12:00:00" },
      { queueId: "q2", status: "FIRST_IN_LINE", at: "11:00:00" },
      { queueId: "q3", status: "FIRST_IN_LINE", at: "09:00:00" },
      { queueId: "q7", status: "WAITING", at: "10:00:00" }, // position 1, nobody ahead
      { queueId: "q5", status: "WAITING", at: "06:00:00" }, // position 2
      { queueId: "q6", status: "WAITING", at: "07:00:00" }, // position 2 as well
      { queueId: "q4", status: "VERIFIED", at: "05:00:00" }, // no position
    ] as const;

    for (const row of rows) {
      await repo.insertEntry({
        entryId: generateId(),
        userId: "u2",
        queueId: row.queueId,
        joinedAt: joined + row.at,
        endedAt: null,
        status: row.status,
        roleIds: [],
      });
    }

    const order = (await buildSession("u2")).activeEntries.map((e) => e.queue?.queueId);
    expect(order).toEqual(["q1", "q3", "q2", "q7", "q5", "q6", "q4"]);
  });
});