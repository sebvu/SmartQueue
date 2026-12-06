/* eslint-disable @typescript-eslint/no-explicit-any */
import { beforeEach, describe, expect, it } from "vitest";
import { POST as addQueuePost } from "@/app/api/addQueue/route";
import { PATCH as editQueuePatch } from "@/app/api/editQueue/route";
import { GET as getQueuesGet } from "@/app/api/getQueues/route";
import { GET as getSingleGet } from "@/app/api/getSingleQueue/route";
import { PATCH as serveUserPatch } from "@/app/api/serveUser/route";
import { GET as userAuthGet, POST as userAuthPost } from "@/app/api/userAuth/route";
import { GET as userQueueGet, PATCH as userQueuePatch, POST as userQueuePost } from "@/app/api/userQueue/route";
import { createSession } from "./auth";
import * as repo from "./repo";
import { resetStore } from "./store";

// Tests for the team's route files. These routes need a login, so each request carries a session
// token (the same "Authorization: Bearer" header the auth helper accepts). A GET handler is called
// with a POST request here, because some handlers read a JSON body and a GET request cannot carry one.
// Demo users: u1 owns organization o1 (queues q1 to q5), u2 is an admin, u3 is a regular user.
const OWNER = "u1";
const req = async (body: unknown, userId?: string, url = "http://x/api") =>
  new Request(url, {
    method: "POST",
    headers: userId ? { authorization: `Bearer ${await createSession(userId)}` } : {},
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
const json = async (r: Response) => (await r.json()) as any;

beforeEach(async () => {
  await resetStore();
});

describe("getQueues and getSingleQueue", () => {
  it("lists the queues the person owns or manages, and needs a login", async () => {
    const res = await getQueuesGet(await req({}, OWNER));
    expect(res.status).toBe(200);
    expect((await json(res)).length).toBe((await repo.listQueues()).filter((q) => q.orgId === "o1").length);
    expect((await json(await getQueuesGet(await req({}, "u3")))).length).toBe(0);
    expect((await getQueuesGet(await req({}))).status).toBe(401);
  });
  it("returns one queue, or a clear error", async () => {
    expect((await json(await getSingleGet(await req({ queueId: "q1" })))).name).toBe("General Advising");
    expect((await getSingleGet(await req({}))).status).toBe(400);
    expect((await getSingleGet(await req({ queueId: "nope" }))).status).toBe(400);
    expect((await getSingleGet(await req("{"))).status).toBe(500);
  });
});

describe("addQueue and editQueue", () => {
  const newQueue = { orgId: "o1", name: "New", description: "d", expectedDurationMinutes: 10, priorityLevel: "LOW", maxCapacity: 5 };
  it("lets the owner add a queue that every other route can see", async () => {
    const res = await addQueuePost(await req(newQueue, OWNER));
    expect(res.status).toBe(201);
    const made = await json(res);
    expect((await repo.findQueue(made.queueId))?.isOpen && (await repo.findQueue(made.queueId))?.isActive).toBe(true);
    expect((await json(await getSingleGet(await req({ queueId: made.queueId })))).name).toBe("New");
    expect((await addQueuePost(await req("{", OWNER))).status).toBe(500);
  });
  it("refuses people who do not own the organization", async () => {
    expect((await addQueuePost(await req(newQueue))).status).toBe(401);
    expect((await addQueuePost(await req(newQueue, "u3"))).status).toBe(403);
    expect((await addQueuePost(await req({ ...newQueue, orgId: "nope" }, OWNER))).status).toBe(403);
  });
  it("edits only the fields that are sent", async () => {
    const res = await editQueuePatch(
      await req({ queueId: "q1", name: "Renamed", description: "x", expectedDurationMinutes: 20, priorityLevel: "HIGH", isOpen: false, maxCapacity: 9 }, OWNER)
    );
    expect(res.status).toBe(200);
    expect(await json(res)).toMatchObject({ name: "Renamed", description: "x", expectedDurationMinutes: 20, priorityLevel: "HIGH", isOpen: false, maxCapacity: 9 });
    const untouched = await editQueuePatch(await req({ queueId: "q2" }, OWNER));
    expect((await json(untouched)).name).toBe("Financial Aid");
  });
  it("404s for an unknown queue, 403s for a non-owner and 500s for bad JSON", async () => {
    expect((await editQueuePatch(await req({ queueId: "nope" }, OWNER))).status).toBe(404);
    expect((await editQueuePatch(await req({ queueId: "q1", name: "X" }, "u3"))).status).toBe(403);
    expect((await editQueuePatch(await req("{", OWNER))).status).toBe(500);
  });
});

describe("serveUser", () => {
  it("promotes the first waiting person to SERVING and completes the current one", async () => {
    const beforeId = (await repo.listEntriesByQueue("q4", ["SERVING"]))[0].entryId;
    const res = await serveUserPatch(await req({ queueId: "q4" }, OWNER));
    expect(res.status).toBe(200);
    const before = (await repo.findEntry(beforeId))!;
    expect(before.status).toBe("COMPLETED");
    expect(before.endedAt).not.toBeNull();
    const { completed, serving } = await json(res);
    expect(completed.entryId).toBe(beforeId);
    expect(serving.userId).toBe("u4"); // first in q4's waiting order
    expect(serving.status).toBe("SERVING");
  });
  it("serves from a queue with nobody at the counter", async () => {
    const { completed, serving } = await json(await serveUserPatch(await req({ queueId: "q1" }, OWNER)));
    expect(completed).toBeNull();
    expect(serving.userId).toBe("u4");
  });
  it("rejects a missing queue id, an unknown queue, bad JSON and people who cannot manage it", async () => {
    expect((await serveUserPatch(await req({}, OWNER))).status).toBe(400);
    expect((await serveUserPatch(await req({ queueId: "nope" }, OWNER))).status).toBe(404);
    expect((await serveUserPatch(await req("{", OWNER))).status).toBe(500);
    expect((await serveUserPatch(await req({ queueId: "q1" }, "u3"))).status).toBe(403);
    expect((await serveUserPatch(await req({ queueId: "q1" }))).status).toBe(401);
  });
});

describe("userAuth", () => {
  const account = { username: "tester", email: " Tester@Example.com ", password: "secret123" };
  it("registers, refuses a duplicate, and rejects bad input", async () => {
    const res = await userAuthPost(await req(account));
    expect(res.status).toBe(201);
    expect((await json(res)).email).toBe("tester@example.com");
    expect((await userAuthPost(await req({ ...account, email: "sam@example.com" }))).status).toBe(409);
    expect((await userAuthPost(await req({}))).status).toBe(400);
  });
  it("logs in with the email and password in the URL", async () => {
    await userAuthPost(await req(account));
    const url = (e: string, p: string) => new Request(`http://x/api?email=${e}&password=${p}`);
    const ok = await userAuthGet(url("tester@example.com", "secret123"));
    expect(ok.status).toBe(200);
    expect((await json(ok)).exists).toBe(true);
    expect((await userAuthGet(url("tester@example.com", "wrong"))).status).toBe(401);
    expect((await userAuthGet(new Request("http://x/api?email=a@b.co"))).status).toBe(400);
  });
});

describe("userQueue (join, position, leave)", () => {
  it("joins a queue as the logged-in person, and refuses a duplicate or an unknown queue", async () => {
    const res = await userQueuePost(await req({ queueId: "q1", roleIds: [] }, "u2"));
    expect(res.status).toBe(201);
    const body = await json(res);
    expect(body.entry.userId).toBe("u2");
    expect(body.entry.status).toBe("WAITING");
    expect((await userQueuePost(await req({ queueId: "q1", roleIds: [] }, "u2"))).status).toBe(409);
    expect((await userQueuePost(await req({ queueId: "nope", roleIds: [] }, "u2"))).status).toBe(404);
    expect((await userQueuePost(await req({ queueId: "q1", roleIds: "x" }, "u2"))).status).toBe(400);
    expect((await userQueuePost(await req({}, "u2"))).status).toBe(400);
    expect((await userQueuePost(await req("{", "u2"))).status).toBe(500);
    expect((await userQueuePost(await req({ queueId: "q1" }))).status).toBe(401);
  });
  it("refuses to join a closed queue", async () => {
    await repo.updateQueue("q1", { isOpen: false });
    expect((await userQueuePost(await req({ queueId: "q1", roleIds: [] }, "u2"))).status).toBe(400);
  });
  it("finds the logged-in person's position, or null when they are not in the queue", async () => {
    const mine = await json(await userQueueGet(new Request("http://x/api?queueId=q1", { headers: { authorization: `Bearer ${await createSession("u3")}` } })));
    expect(mine.entry.userId).toBe("u3");
    expect(mine.position).toBe(await repo.getEntryPosition(mine.entry.entryId));
    const none = await json(await userQueueGet(new Request("http://x/api?queueId=q1", { headers: { authorization: `Bearer ${await createSession("u2")}` } })));
    expect(none).toEqual({ entry: null, position: null });
    expect((await userQueueGet(new Request("http://x/api", { headers: { authorization: `Bearer ${await createSession("u2")}` } }))).status).toBe(400);
    expect((await userQueueGet(new Request("http://x/api?queueId=nope", { headers: { authorization: `Bearer ${await createSession("u2")}` } }))).status).toBe(404);
  });
  it("leaves a queue, 404s if not in it, and 500s on bad JSON", async () => {
    const res = await userQueuePatch(await req({ queueId: "q1" }, "u3"));
    expect(res.status).toBe(200);
    expect((await json(res)).entry.status).toBe("CANCELLED");
    expect((await userQueuePatch(await req({ queueId: "q1" }, "u2"))).status).toBe(404);
    expect((await userQueuePatch(await req({ queueId: "nope" }, "u2"))).status).toBe(404);
    expect((await userQueuePatch(await req({}, "u2"))).status).toBe(400);
    expect((await userQueuePatch(await req("{", "u2"))).status).toBe(500);
  });
});