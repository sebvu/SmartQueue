/* eslint-disable @typescript-eslint/no-explicit-any */
import { beforeEach, describe, expect, it } from "vitest";
import { GET as listGet, POST as addPost } from "@/app/api/queues/[queueId]/admins/route";
import { PATCH as updatePatch, DELETE as removeDelete } from "@/app/api/queues/[queueId]/admins/[userId]/route";
import { PATCH as serveUser } from "@/app/api/serveUser/route";
import { PATCH as removeUser } from "@/app/api/removeUser/route";
import { GET as reportsGet } from "@/app/api/admin/reports/route";
import { createSession } from "./auth";
import { getDb, migrate } from "./db";
import * as repo from "./repo";
import { resetStore } from "./store";

// Demo users: u1 owns organization o1 (queues q1 to q5), u2 is an admin on q1, q2 and q4,
// u3 (Sam) is a regular user, u6 owns organization o2.
const auth = async (userId?: string): Promise<Record<string, string>> =>
  userId ? { authorization: `Bearer ${await createSession(userId)}` } : {};
const call = async (method: string, userId: string | undefined, body?: unknown) =>
  new Request("http://x/api", {
    method,
    headers: { "content-type": "application/json", ...(await auth(userId)) },
    body: body === undefined ? undefined : typeof body === "string" ? body : JSON.stringify(body),
  });
const ctx = (queueId: string, userId?: string) => ({ params: Promise.resolve({ queueId, userId: userId ?? "" }) });
const json = async (r: Response) => (await r.json()) as any;

beforeEach(async () => {
  await resetStore();
});

describe("owners manage a queue's admins", () => {
  it("lists the admins with what each may do", async () => {
    const res = await listGet(await call("GET", "u1"), ctx("q1"));
    expect(res.status).toBe(200);
    const admins = (await json(res)).data;
    expect(admins).toEqual([
      { userId: "u2", name: expect.any(String), email: "admin@example.com", canServeEntries: true, canRemoveEntries: true, canApproveEntries: true, canAssignRoles: true, canCreateRoles: false },
    ]);
  });

  it("adds an admin by email, with chosen permissions", async () => {
    const res = await addPost(await call("POST", "u1", { email: " SAM@example.com ", canRemoveEntries: false }), ctx("q1"));
    expect(res.status).toBe(201);
    expect((await json(res)).data).toMatchObject({ userId: "u3", canServeEntries: true, canRemoveEntries: false });
    expect((await repo.findAdminPermission("u3", "q1"))?.canRemoveEntries).toBe(false);
  });

  it("changes and removes an admin's permissions", async () => {
    const changed = await updatePatch(await call("PATCH", "u1", { canServeEntries: false }), ctx("q1", "u2"));
    expect(changed.status).toBe(200);
    expect((await json(changed)).data).toMatchObject({ canServeEntries: false, canRemoveEntries: true });
    expect((await removeDelete(await call("DELETE", "u1"), ctx("q1", "u2"))).status).toBe(200);
    expect(await repo.findAdminPermission("u2", "q1")).toBeNull();
  });

  it("refuses bad input and people who are not admins", async () => {
    expect((await addPost(await call("POST", "u1", {}), ctx("q1"))).status).toBe(400);
    expect((await addPost(await call("POST", "u1", { email: "nobody@example.com" }), ctx("q1"))).status).toBe(404);
    expect((await addPost(await call("POST", "u1", { email: "owner@example.com" }), ctx("q1"))).status).toBe(400);
    expect((await addPost(await call("POST", "u1", { email: "admin@example.com" }), ctx("q1"))).status).toBe(409);
    expect((await addPost(await call("POST", "u1", { email: "sam@example.com", canServeEntries: "yes" }), ctx("q1"))).status).toBe(400);
    expect((await addPost(await call("POST", "u1", "{"), ctx("q1"))).status).toBe(400);
    expect((await updatePatch(await call("PATCH", "u1", {}), ctx("q1", "u2"))).status).toBe(400);
    expect((await updatePatch(await call("PATCH", "u1", { canServeEntries: false }), ctx("q1", "u3"))).status).toBe(404);
    expect((await removeDelete(await call("DELETE", "u1"), ctx("q1", "u3"))).status).toBe(404);
  });

  it("only lets the owner of that organization manage admins", async () => {
    expect((await listGet(await call("GET", undefined), ctx("q1"))).status).toBe(401);
    expect((await listGet(await call("GET", "u2"), ctx("q1"))).status).toBe(403); // an admin cannot manage admins
    expect((await listGet(await call("GET", "u6"), ctx("q1"))).status).toBe(403); // owner of a different organization
    expect((await addPost(await call("POST", "u3", { email: "sam@example.com" }), ctx("q1"))).status).toBe(403);
    expect((await updatePatch(await call("PATCH", "u2", { canServeEntries: true }), ctx("q1", "u2"))).status).toBe(403);
    expect((await removeDelete(await call("DELETE", "u2"), ctx("q1", "u2"))).status).toBe(403);
    expect((await listGet(await call("GET", "u1"), ctx("nope"))).status).toBe(404);
  });
});

describe("the permissions are enforced", () => {
  it("stops an admin from serving when the owner turns it off, and allows it again when turned back on", async () => {
    await repo.updateAdminLinePermissions("u2", "q1", { canServeEntries: false });
    const refused = await serveUser(await call("PATCH", "u2", { queueId: "q1" }));
    expect(refused.status).toBe(403);
    expect((await json(refused)).error).toMatch(/serve/);
    await repo.updateAdminLinePermissions("u2", "q1", { canServeEntries: true });
    expect((await serveUser(await call("PATCH", "u2", { queueId: "q1" }))).status).toBe(200);
  });

  it("stops an admin from removing people when the owner turns it off", async () => {
    await repo.updateAdminLinePermissions("u2", "q1", { canRemoveEntries: false });
    const someone = (await repo.listEntriesByQueue("q1", ["WAITING"]))[0];
    expect((await removeUser(await call("PATCH", "u2", { queueId: "q1", userId: someone.userId }))).status).toBe(403);
    expect((await removeUser(await call("PATCH", "u1", { queueId: "q1", userId: someone.userId }))).status).toBe(200); // the owner still can
  });

  it("gives a newly added admin the dashboard actions and reports for that queue", async () => {
    await addPost(await call("POST", "u1", { email: "sam@example.com" }), ctx("q1"));
    expect((await serveUser(await call("PATCH", "u3", { queueId: "q1" }))).status).toBe(200);
    const report = await reportsGet(new Request("http://x/api/admin/reports?type=queues", { headers: await auth("u3") }));
    expect(report.status).toBe(200);
    expect((await json(report)).data.rows.map((r: any) => r.service)).toEqual(["General Advising"]);
  });
});

describe("database upgrade", () => {
  it("adds the two permission columns to an older database, turned on for existing admins", async () => {
    const db = getDb();
    await db.exec("ALTER TABLE admin_permission DROP COLUMN can_serve_entries");
    await db.exec("ALTER TABLE admin_permission DROP COLUMN can_remove_entries");
    await migrate(db);
    await migrate(db);
    expect(await repo.findAdminPermission("u2", "q1")).toMatchObject({ canServeEntries: true, canRemoveEntries: true });
  });
});