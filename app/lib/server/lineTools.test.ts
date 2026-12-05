/* eslint-disable @typescript-eslint/no-explicit-any */
import { beforeEach, describe, expect, it } from "vitest";
import { POST as approvalPost } from "@/app/api/queues/[queueId]/entries/[entryId]/approval/route";
import { PUT as rolesPut } from "@/app/api/queues/[queueId]/entries/[entryId]/roles/route";
import { GET as rolesGet, POST as rolePost } from "@/app/api/queues/[queueId]/roles/route";
import { PATCH as rolePatch, DELETE as roleDelete } from "@/app/api/queues/[queueId]/roles/[roleId]/route";
import { GET as entriesGet } from "@/app/api/queueEntries/route";
import { POST as joinPost } from "@/app/api/queues/[queueId]/join/route";
import { PATCH as permissionPatch } from "@/app/api/queues/[queueId]/admins/[userId]/route";
import { createSession } from "./auth";
import { getDb, migrate } from "./db";
import { listNotifications } from "./notificationService";
import * as repo from "./repo";
import { resetStore } from "./store";

// Demo: u1 owns o1 (q1 General Advising ... q5), u2 is an admin on q1, u3 Sam and u7 Marcus are regular users.
// q1's roles: r3 Has Appointment (8), r1 Graduating Senior (5), r2 Walk-in (0).
const call = (method: string, userId?: string, body?: unknown, url = "http://x/api") =>
  new Request(url, {
    method,
    headers: { "content-type": "application/json", ...(userId ? { authorization: `Bearer ${createSession(userId)}` } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
const p = (params: Record<string, string>) => ({ params: Promise.resolve(params) as any });
const json = async (r: Response) => (await r.json()) as any;
const waitingOrder = () => repo.listWaitingOrdered("q1").map((e) => e.userId);

beforeEach(() => resetStore());

describe("queues that need approval", () => {
  it("holds new people until staff approve them, then gives them a place", async () => {
    repo.updateQueue("q1", { requiresApproval: true });
    expect(repo.findQueue("q1")?.requiresApproval).toBe(true);
    const joined = await json(await joinPost(call("POST", "u7"), p({ queueId: "q1" })));
    expect(joined.data.entry.status).toBe("PENDING_APPROVAL");
    expect(joined.data.position).toBeNull();

    const list = await json(await entriesGet(call("GET", "u2", undefined, "http://x/api?queueId=q1")));
    expect(list.pending.map((e: any) => e.userId)).toEqual(["u7"]);

    const entryId = joined.data.entry.entryId;
    const ok = await approvalPost(call("POST", "u2", { approve: true }), p({ queueId: "q1", entryId }));
    expect(ok.status).toBe(200);
    expect((await json(ok)).data.status).toBe("WAITING");
    expect(waitingOrder()).toContain("u7");
    expect(listNotifications("u7").some((n) => n.message.includes("approved"))).toBe(true);
    expect((await approvalPost(call("POST", "u2", { approve: true }), p({ queueId: "q1", entryId }))).status).toBe(409);
  });

  it("can decline a request", async () => {
    repo.updateQueue("q1", { requiresApproval: true });
    const entryId = (await json(await joinPost(call("POST", "u7"), p({ queueId: "q1" })))).data.entry.entryId;
    const res = await approvalPost(call("POST", "u1", { approve: false }), p({ queueId: "q1", entryId }));
    expect((await json(res)).data.status).toBe("REMOVED");
    expect(listNotifications("u7").some((n) => n.message.includes("declined"))).toBe(true);
  });

  it("checks who may approve and what was sent", async () => {
    repo.updateQueue("q1", { requiresApproval: true });
    const entryId = (await json(await joinPost(call("POST", "u7"), p({ queueId: "q1" })))).data.entry.entryId;
    expect((await approvalPost(call("POST", "u3", { approve: true }), p({ queueId: "q1", entryId }))).status).toBe(403);
    repo.updateAdminLinePermissions("u2", "q1", { canApproveEntries: false });
    expect((await approvalPost(call("POST", "u2", { approve: true }), p({ queueId: "q1", entryId }))).status).toBe(403);
    expect((await approvalPost(call("POST", "u1", { approve: "yes" }), p({ queueId: "q1", entryId }))).status).toBe(400);
    expect((await approvalPost(call("POST", "u1", { approve: true }), p({ queueId: "q1", entryId: "nope" }))).status).toBe(404);
    expect((await approvalPost(call("POST", "u1", { approve: true }), p({ queueId: "q2", entryId }))).status).toBe(404);
  });

  it("lets everyone straight in when approval is off", async () => {
    const joined = await json(await joinPost(call("POST", "u7"), p({ queueId: "q1" })));
    expect(joined.data.entry.status).toBe("WAITING");
  });
});

describe("priority roles", () => {
  it("moves a person up when staff give them a role", async () => {
    const sam = repo.listEntriesByQueue("q1", ["WAITING"]).find((e) => e.userId === "u3")!;
    const before = waitingOrder().indexOf("u3");
    const res = await rolesPut(call("PUT", "u2", { roleIds: ["r3"] }), p({ queueId: "q1", entryId: sam.entryId }));
    expect(res.status).toBe(200);
    expect(waitingOrder()[0]).toBe("u3");
    expect(before).toBeGreaterThan(0);
    expect(listNotifications("u3").some((n) => n.message.startsWith("Your position is now 1"))).toBe(true);
    await rolesPut(call("PUT", "u2", { roleIds: [] }), p({ queueId: "q1", entryId: sam.entryId }));
    expect(waitingOrder().indexOf("u3")).toBe(before);
  });

  it("lets the owner create, change and delete roles, and lists them by weight", async () => {
    const made = await rolePost(call("POST", "u1", { name: "Veteran", priorityWeight: 9 }), p({ queueId: "q1" }));
    expect(made.status).toBe(201);
    const role = (await json(made)).data;
    const list = (await json(await rolesGet(call("GET", "u2"), p({ queueId: "q1" })))).data;
    expect(list[0].name).toBe("Veteran");
    const changed = await rolePatch(call("PATCH", "u1", { priorityWeight: 1 }), p({ queueId: "q1", roleId: role.roleId }));
    expect((await json(changed)).data.priorityWeight).toBe(1);
    expect((await roleDelete(call("DELETE", "u1"), p({ queueId: "q1", roleId: "r3" }))).status).toBe(200);
    expect(repo.findCustomRole("r3")).toBeNull();
  });

  it("checks permissions and input", async () => {
    // u2 may assign roles on q1 but not create them (demo data)
    expect((await rolePost(call("POST", "u2", { name: "X", priorityWeight: 1 }), p({ queueId: "q1" }))).status).toBe(403);
    await permissionPatch(call("PATCH", "u1", { canCreateRoles: true }), p({ queueId: "q1", userId: "u2" }));
    expect((await rolePost(call("POST", "u2", { name: "X", priorityWeight: 1 }), p({ queueId: "q1" }))).status).toBe(201);
    expect((await rolePost(call("POST", "u1", { name: "x", priorityWeight: 1 }), p({ queueId: "q1" }))).status).toBe(409);
    expect((await rolePost(call("POST", "u1", { name: "", priorityWeight: -1 }), p({ queueId: "q1" }))).status).toBe(400);
    expect((await rolePatch(call("PATCH", "u1", {}), p({ queueId: "q1", roleId: "r1" }))).status).toBe(400);
    expect((await rolePatch(call("PATCH", "u1", { name: "Y" }), p({ queueId: "q2", roleId: "r1" }))).status).toBe(404);
    expect((await rolesGet(call("GET", "u3"), p({ queueId: "q1" }))).status).toBe(403);

    const sam = repo.listEntriesByQueue("q1", ["WAITING"]).find((e) => e.userId === "u3")!;
    expect((await rolesPut(call("PUT", "u3", { roleIds: ["r3"] }), p({ queueId: "q1", entryId: sam.entryId }))).status).toBe(403);
    expect((await rolesPut(call("PUT", "u1", { roleIds: ["r4"] }), p({ queueId: "q1", entryId: sam.entryId }))).status).toBe(404); // r4 is Financial Aid's
    expect((await rolesPut(call("PUT", "u1", { roleIds: "r3" }), p({ queueId: "q1", entryId: sam.entryId }))).status).toBe(400);
    await permissionPatch(call("PATCH", "u1", { canAssignRoles: false }), p({ queueId: "q1", userId: "u2" }));
    expect(repo.findAdminPermission("u2", "q1")).toMatchObject({ canAssignRoles: false, canCreateRoles: false });
    expect((await rolesPut(call("PUT", "u2", { roleIds: ["r3"] }), p({ queueId: "q1", entryId: sam.entryId }))).status).toBe(403);
    repo.setEntryStatus(sam.entryId, "COMPLETED", new Date().toISOString());
    expect((await rolesPut(call("PUT", "u1", { roleIds: ["r3"] }), p({ queueId: "q1", entryId: sam.entryId }))).status).toBe(409);
  });
});

describe("database upgrade", () => {
  it("adds requires_approval to an older database, turned off", () => {
    const db = getDb();
    db.exec("ALTER TABLE queue DROP COLUMN requires_approval");
    migrate(db);
    migrate(db);
    expect(repo.findQueue("q1")?.requiresApproval).toBe(false);
  });
});
