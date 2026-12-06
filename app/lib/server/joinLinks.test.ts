/* eslint-disable @typescript-eslint/no-explicit-any */
import { beforeEach, describe, expect, it } from "vitest";
import { GET as listGet, POST as createPost } from "@/app/api/queues/[queueId]/links/route";
import { DELETE as revokeDelete } from "@/app/api/queues/[queueId]/links/[linkId]/route";
import { GET as infoGet, POST as joinPost } from "@/app/api/join-links/[token]/route";
import { DELETE as queueDelete } from "@/app/api/queues/[queueId]/route";
import { createSession } from "./auth";
import { getDb } from "./db";
import { linkStatus } from "./joinLinkService";
import * as repo from "./repo";
import { resetStore } from "./store";

// Demo users: u1 owns o1 (queues q1 to q5), u2 is an admin on q1, q2 and q4, u3 (Sam) is a regular user,
// u7 (Marcus) is a regular user who is not in q1. q3 is IT Help Desk, which is inactive.
const call = async (method: string, userId?: string, body?: unknown) =>
  new Request("http://x/api", {
    method,
    headers: { "content-type": "application/json", ...(userId ? { authorization: `Bearer ${await createSession(userId)}` } : {}) },
    body: body === undefined ? undefined : typeof body === "string" ? body : JSON.stringify(body),
  });
const q = (queueId: string, linkId = "") => ({ params: Promise.resolve({ queueId, linkId }) });
const t = (token: string) => ({ params: Promise.resolve({ token }) });
const json = async (r: Response) => (await r.json()) as any;
const makeLink = async (body: unknown = {}, userId = "u1", queueId = "q1") =>
  (await json(await createPost(await call("POST", userId, body), q(queueId)))).data;

beforeEach(async () => {
  await resetStore();
});

describe("making and listing join links", () => {
  it("lets the owner and the queue's admins make links", async () => {
    const owner = await createPost(await call("POST", "u1", { maxUses: 3, expiresInHours: 2 }), q("q1"));
    expect(owner.status).toBe(201);
    const link = (await json(owner)).data;
    expect(link).toMatchObject({ maxUses: 3, useCount: 0, status: "ACTIVE", path: `/join/${link.token}` });
    expect(Date.parse(link.expiresAt) - Date.now()).toBeGreaterThan(1.9 * 3600 * 1000);
    expect((await createPost(await call("POST", "u2", {}), q("q1"))).status).toBe(201);
    const list = (await json(await listGet(await call("GET", "u2"), q("q1")))).data;
    expect(list).toHaveLength(2);
  });

  it("refuses other people and bad limits", async () => {
    expect((await createPost(await call("POST", undefined, {}), q("q1"))).status).toBe(401);
    expect((await createPost(await call("POST", "u3", {}), q("q1"))).status).toBe(403);
    expect((await createPost(await call("POST", "u2", {}), q("q3"))).status).toBe(403);
    expect((await listGet(await call("GET", "u3"), q("q1"))).status).toBe(403);
    expect((await createPost(await call("POST", "u1", {}), q("nope"))).status).toBe(404);
    const bad = await createPost(await call("POST", "u1", { maxUses: 0, expiresInHours: -1 }), q("q1"));
    expect(bad.status).toBe(400);
    expect(Object.keys((await json(bad)).error.fields).sort()).toEqual(["expiresInHours", "maxUses"]);
    expect((await createPost(await call("POST", "u1", { maxUses: 2.5 }), q("q1"))).status).toBe(400);
    expect((await createPost(await call("POST", "u1", "{"), q("q1"))).status).toBe(400);
  });
});

describe("using a join link", () => {
  it("shows the queue and joins it", async () => {
    const link = await makeLink();
    const info = (await json(await infoGet(await call("GET", "u7"), t(link.token)))).data;
    expect(info).toMatchObject({ queueId: "q1", queueName: "General Advising", queueOpen: true, status: "ACTIVE" });
    const joined = await joinPost(await call("POST", "u7"), t(link.token));
    expect(joined.status).toBe(201);
    expect((await json(joined)).data.entry.queueId).toBe("q1");
    expect((await repo.findJoinLink(link.linkId))?.useCount).toBe(1);
  });

  it("stops after the click limit, and does not count a failed join", async () => {
    const link = await makeLink({ maxUses: 1 });
    expect((await joinPost(await call("POST", "u3"), t(link.token))).status).toBe(409); // Sam is already in q1
    expect((await repo.findJoinLink(link.linkId))?.useCount).toBe(0);
    expect((await joinPost(await call("POST", "u7"), t(link.token))).status).toBe(201);
    const used = await joinPost(await call("POST", "u2"), t(link.token));
    expect(used.status).toBe(410);
    expect((await json(used)).error.code).toBe("LINK_USED_UP");
  });

  it("stops when it expires or is revoked", async () => {
    const expiring = await makeLink({ expiresInHours: 1 });
    await getDb().prepare("UPDATE join_link SET expires_at = ? WHERE link_id = ?").run("2000-01-01T00:00:00.000Z", expiring.linkId);
    expect((await json(await joinPost(await call("POST", "u7"), t(expiring.token)))).error.code).toBe("LINK_EXPIRED");

    const revoked = await makeLink();
    const off = await revokeDelete(await call("DELETE", "u2"), q("q1", revoked.linkId));
    expect((await json(off)).data.status).toBe("REVOKED");
    expect((await json(await joinPost(await call("POST", "u7"), t(revoked.token)))).error.code).toBe("LINK_REVOKED");
  });

  it("needs a login and a real link", async () => {
    const link = await makeLink();
    expect((await infoGet(await call("GET"), t(link.token))).status).toBe(401);
    expect((await joinPost(await call("POST"), t(link.token))).status).toBe(401);
    expect((await infoGet(await call("GET", "u7"), t("nope"))).status).toBe(404);
    expect((await revokeDelete(await call("DELETE", "u1"), q("q1", "nope"))).status).toBe(404);
    expect((await revokeDelete(await call("DELETE", "u3"), q("q1", link.linkId))).status).toBe(403);
  });

  it("reports the status of each kind of link", () => {
    const base = { linkId: "l", token: "t", queueId: "q1", createdBy: "u1", createdAt: "", expiresAt: null, maxUses: null, useCount: 0, revokedAt: null };
    expect(linkStatus(base)).toBe("ACTIVE");
    expect(linkStatus({ ...base, maxUses: 2, useCount: 2 })).toBe("USED_UP");
    expect(linkStatus({ ...base, expiresAt: "2000-01-01T00:00:00Z" })).toBe("EXPIRED");
    expect(linkStatus({ ...base, revokedAt: "x" })).toBe("REVOKED");
  });
});

describe("deleting a queue", () => {
  it("lets only the owner delete, and removes what belongs to the queue", async () => {
    const link = await makeLink();
    expect((await queueDelete(await call("DELETE", "u2"), q("q1"))).status).toBe(403);
    expect((await queueDelete(await call("DELETE", "u3"), q("q1"))).status).toBe(403);
    expect((await queueDelete(await call("DELETE"), q("q1"))).status).toBe(401);
    const res = await queueDelete(await call("DELETE", "u1"), q("q1"));
    expect(res.status).toBe(200);
    expect(await repo.findQueue("q1")).toBeNull();
    expect(await repo.listEntriesByQueue("q1")).toHaveLength(0);
    expect(await repo.findAdminPermission("u2", "q1")).toBeNull();
    expect(await repo.findJoinLink(link.linkId)).toBeNull();
    expect((await queueDelete(await call("DELETE", "u1"), q("q1"))).status).toBe(404);
    expect(await repo.deleteQueue("q1")).toBe(false);
  });
});