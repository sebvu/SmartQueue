/* eslint-disable @typescript-eslint/no-explicit-any */
import { beforeEach, describe, expect, it } from "vitest";
import { DELETE as queueDelete } from "@/app/api/queues/[queueId]/route";
import { DELETE as orgDelete } from "@/app/api/organizations/[orgId]/route";
import { POST as joinPost } from "@/app/api/queues/[queueId]/join/route";
import { GET as linkInfo } from "@/app/api/join-links/[token]/route";
import { POST as createLink } from "@/app/api/queues/[queueId]/links/route";
import { createSession } from "./auth";
import { getDb, migrate } from "./db";
import { getMyHistory } from "./myEntriesService";
import { listNotifications } from "./notificationService";
import * as repo from "./repo";
import { generateReport } from "./reportService";
import { buildSession } from "./sessionService";
import { resetStore } from "./store";

// Deleting keeps every row (no hard deletes) but the app no longer shows the item anywhere, reports included.
// Demo: u1 owns o1 (q1 to q5), u2 is an admin on q1, q2 and q4, u3 Sam waits in q1, u6 owns o2.
const call = async (method: string, userId?: string, body?: unknown) =>
  new Request("http://x/api", {
    method,
    headers: { "content-type": "application/json", ...(userId ? { authorization: `Bearer ${await createSession(userId)}` } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
const p = (params: Record<string, string>) => ({ params: Promise.resolve(params) as any });
const json = async (r: Response) => (await r.json()) as any;
const raw = async (sql: string, ...args: unknown[]) => (await getDb().prepare(sql).get(...args)) as any;
const user = async (id: string) => (await repo.findUserById(id))!;

beforeEach(async () => {
  await resetStore();
});

describe("deleting a queue", () => {
  it("only the owner can delete it", async () => {
    expect((await queueDelete(await call("DELETE", "u2"), p({ queueId: "q1" }))).status).toBe(403);
    expect((await queueDelete(await call("DELETE", "u3"), p({ queueId: "q1" }))).status).toBe(403);
    expect((await queueDelete(await call("DELETE"), p({ queueId: "q1" }))).status).toBe(401);
    expect((await queueDelete(await call("DELETE", "u1"), p({ queueId: "nope" }))).status).toBe(404);
  });

  it("keeps the rows but hides the queue everywhere, and takes people out of line", async () => {
    const link = (await json(await createLink(await call("POST", "u1", {}), p({ queueId: "q1" })))).data;
    const waitingBefore = await repo.listEntriesByQueue("q1", ["WAITING"]);
    expect(waitingBefore.length).toBeGreaterThan(0);

    const res = await queueDelete(await call("DELETE", "u1"), p({ queueId: "q1" }));
    expect(res.status).toBe(200);

    // still in the database, just marked
    expect((await raw("SELECT deleted_at, status FROM queue WHERE queue_id = 'q1'")).deleted_at).not.toBeNull();
    expect((await raw("SELECT COUNT(*) AS n FROM queue_entry WHERE queue_id = 'q1'")).n).toBeGreaterThan(0);
    expect((await raw("SELECT COUNT(*) AS n FROM service s JOIN queue q ON q.service_id = s.service_id WHERE q.queue_id = 'q1'")).n).toBe(1);

    // people who were waiting are out of line and were told
    for (const e of waitingBefore) {
      expect((await repo.findEntry(e.entryId))?.status).toBe("REMOVED");
      expect((await listNotifications(e.userId)).some((n) => n.message.includes("was closed"))).toBe(true);
    }

    // gone from the app
    expect(await repo.findQueue("q1")).toBeNull();
    expect((await repo.listQueues()).map((q) => q.queueId)).not.toContain("q1");
    expect((await repo.listManagedQueues("u1")).map((q) => q.queueId)).not.toContain("q1");
    expect(await repo.listAdminQueueIds("u2")).not.toContain("q1");
    expect((await joinPost(await call("POST", "u7"), p({ queueId: "q1" }))).status).toBe(404);
    expect((await linkInfo(await call("GET", "u7"), p({ token: link.token }))).status).toBe(404);
    expect((await getMyHistory("u3")).some((h) => h.entry.queueId === "q1")).toBe(false);
    const report = await generateReport(await user("u1"), { type: "queues" });
    expect(report.queues.map((q) => q.queueId)).not.toContain("q1");
    expect(report.rows.map((r: any) => r.service)).not.toContain("General Advising");

    // deleting again finds nothing
    expect((await queueDelete(await call("DELETE", "u1"), p({ queueId: "q1" }))).status).toBe(404);
    expect(await repo.softDeleteQueue("q1", new Date().toISOString())).toBeNull();
  });
});

describe("deleting an organization", () => {
  it("only its owner can delete it", async () => {
    expect((await orgDelete(await call("DELETE", "u2"), p({ orgId: "o1" }))).status).toBe(403);
    expect((await orgDelete(await call("DELETE", "u6"), p({ orgId: "o1" }))).status).toBe(403);
    expect((await orgDelete(await call("DELETE", "u3"), p({ orgId: "o1" }))).status).toBe(403);
    expect((await orgDelete(await call("DELETE"), p({ orgId: "o1" }))).status).toBe(401);
    expect((await orgDelete(await call("DELETE", "u1"), p({ orgId: "nope" }))).status).toBe(404);
  });

  it("keeps the rows, hides the organization and all its queues, and takes people out of line", async () => {
    const ownerBefore = await buildSession("u1");
    expect(ownerBefore.organizations.map((o) => o.orgId)).toContain("o1");
    const sam = (await repo.listEntriesByQueue("q1", ["WAITING"])).find((e) => e.userId === "u3")!;

    const res = await orgDelete(await call("DELETE", "u1"), p({ orgId: "o1" }));
    expect(res.status).toBe(200);

    expect((await raw("SELECT deleted_at FROM organization WHERE org_id = 'o1'")).deleted_at).not.toBeNull();
    expect((await raw("SELECT COUNT(*) AS n FROM queue q JOIN service s ON s.service_id = q.service_id WHERE s.org_id = 'o1' AND q.deleted_at IS NULL")).n).toBe(0);
    expect((await raw("SELECT COUNT(*) AS n FROM queue q JOIN service s ON s.service_id = q.service_id WHERE s.org_id = 'o1'")).n).toBe(5);

    expect(await repo.findOrganization("o1")).toBeNull();
    expect((await repo.listQueues()).every((q) => q.orgId !== "o1")).toBe(true);
    expect((await buildSession("u1")).organizations.map((o) => o.orgId)).not.toContain("o1");
    expect((await buildSession("u2")).organizations.map((o) => o.orgId)).not.toContain("o1");
    expect((await repo.findEntry(sam.entryId))?.status).toBe("REMOVED");
    expect((await listNotifications("u3")).some((n) => n.message.includes("was closed"))).toBe(true);
    expect((await orgDelete(await call("DELETE", "u1"), p({ orgId: "o1" }))).status).toBe(404);
    expect(await repo.softDeleteOrganization("o1", new Date().toISOString())).toBeNull();

    // the other organization is untouched
    expect(await repo.findOrganization("o2")).not.toBeNull();
    expect((await buildSession("u6")).organizations.map((o) => o.orgId)).toContain("o2");
  });
});

describe("database upgrade", () => {
  it("adds deleted_at to organizations and queues in an older database", async () => {
    const db = getDb();
    await db.exec("ALTER TABLE organization DROP COLUMN deleted_at");
    await db.exec("ALTER TABLE queue DROP COLUMN deleted_at");
    await migrate(db);
    await migrate(db);
    expect(await repo.findOrganization("o1")).not.toBeNull();
    expect(await repo.findQueue("q1")).not.toBeNull();
  });
});
