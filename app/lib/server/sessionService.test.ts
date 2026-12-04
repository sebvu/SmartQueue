import { beforeEach, describe, it, expect } from "vitest";
import { buildSession } from "./sessionService";
import { resetStore } from "./store";

beforeEach(() => resetStore());

describe("sessionService", () => {
  it("composes identity, profile, entries, unread count, and affiliations", () => {
    const snap = buildSession("u3");
    expect(snap.user.email).toBe("sam@example.com");
    expect(snap.profile.fullName).toBe("Sam Student");
    expect(snap.activeEntries.every((e) => e.entry.userId === "u3")).toBe(true);
    expect(snap.unreadCount).toBeGreaterThan(0);
    expect(snap.canManage).toBe(false);
    expect(snap.organizations).toEqual([]);
  });

  it("reports management only for owned orgs and administered queues", () => {
    const owner = buildSession("u1");
    expect(owner.canManage).toBe(true);
    expect(owner.organizations[0]).toMatchObject({ orgId: "o1", role: "OWNER" });
    const admin = buildSession("u2");
    expect(admin.canManage).toBe(true);
    expect(admin.organizations.every((o) => o.role === "ADMIN")).toBe(true);
    expect(admin.organizations.flatMap((o) => o.adminQueueIds).sort()).toEqual(["q1", "q2", "q4"]);
  });
});