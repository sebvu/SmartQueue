import { beforeEach, describe, expect, it } from "vitest";
import { PATCH as serveUser } from "@/app/api/serveUser/route";
import { PATCH as removeUser } from "@/app/api/removeUser/route";
import { createSession } from "./auth";
import { listNotifications } from "./notificationService";
import * as repo from "./repo";
import { resetStore } from "./store";

// Demo users: u1 owns organization o1 (queues q1 to q5), u2 is an admin on q1, q2 and q4, u3 is a regular user.
const patch = async (handler: (request: Request) => Promise<Response>, body: unknown, userId?: string) =>
  handler(
    new Request("http://x/api", {
      method: "PATCH",
      headers: { "content-type": "application/json", ...(userId ? { authorization: `Bearer ${await createSession(userId)}` } : {}) },
      body: typeof body === "string" ? body : JSON.stringify(body),
    }),
  );

beforeEach(async () => {
  await resetStore();
});

describe("serve next (owner or admin of the queue)", () => {
  it("lets the organization owner serve the next person", async () => {
    expect((await patch(serveUser, { queueId: "q1" }, "u1")).status).toBe(200);
  });
  it("lets an admin assigned to the queue serve the next person", async () => {
    const res = await patch(serveUser, { queueId: "q1" }, "u2");
    expect(res.status).toBe(200);
    expect((await res.json()).serving).not.toBeNull();
  });
  it("refuses an admin on a queue they are not assigned to, and regular users", async () => {
    expect((await patch(serveUser, { queueId: "q3" }, "u2")).status).toBe(403);
    expect((await patch(serveUser, { queueId: "q1" }, "u3")).status).toBe(403);
  });
});

describe("remove a person from the line (owner or admin of the queue)", () => {
  const waitingPerson = async () => (await repo.listEntriesByQueue("q1", ["WAITING"]))[0];

  it("lets an admin remove a waiting person, who is told about it", async () => {
    const entry = await waitingPerson();
    const res = await patch(removeUser, { queueId: "q1", userId: entry.userId }, "u2");
    expect(res.status).toBe(200);
    const after = (await repo.findEntry(entry.entryId))!;
    expect(after.status).toBe("REMOVED");
    expect(after.endedAt).not.toBeNull();
    expect((await listNotifications(entry.userId)).some((n) => n.entryId === entry.entryId && n.message.includes("removed"))).toBe(true);
  });
  it("lets the owner remove a person", async () => {
    expect((await patch(removeUser, { queueId: "q1", userId: (await waitingPerson()).userId }, "u1")).status).toBe(200);
  });
  it("404s when that person is not in the queue, or the queue does not exist", async () => {
    expect((await patch(removeUser, { queueId: "q1", userId: "u7" }, "u1")).status).toBe(404);
    expect((await patch(removeUser, { queueId: "nope", userId: "u7" }, "u1")).status).toBe(404);
  });
  it("refuses regular users, other queues, logged out visitors and bad input", async () => {
    const entry = await waitingPerson();
    const body = { queueId: "q1", userId: entry.userId };
    expect((await patch(removeUser, body, "u3")).status).toBe(403);
    expect((await patch(removeUser, { ...body, queueId: "q3" }, "u2")).status).toBe(403);
    expect((await patch(removeUser, body)).status).toBe(401);
    expect((await patch(removeUser, { queueId: "q1" }, "u1")).status).toBe(400);
    expect((await patch(removeUser, "{", "u1")).status).toBe(500);
    expect((await repo.findEntry(entry.entryId))?.status).toBe("WAITING");
  });
});