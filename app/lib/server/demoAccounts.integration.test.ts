/* eslint-disable @typescript-eslint/no-explicit-any */
import { readFileSync } from "node:fs";
import { beforeEach, describe, expect, it } from "vitest";
import { POST as addQueuePost } from "@/app/api/addQueue/route";
import { GET as meGet } from "@/app/api/auth/me/route";
import { POST as loginPost } from "@/app/api/auth/login/route";
import { POST as logoutPost } from "@/app/api/auth/logout/route";
import { PATCH as editQueuePatch } from "@/app/api/editQueue/route";
import { GET as historyGet } from "@/app/api/me/history/route";
import { GET as entriesGet } from "@/app/api/me/entries/route";
import { PATCH as notificationPatch } from "@/app/api/me/notifications/[id]/route";
import { GET as notificationsGet } from "@/app/api/me/notifications/route";
import { POST as markAllNotificationsReadPost } from "@/app/api/me/notifications/read-all/route";
import { POST as joinPost } from "@/app/api/queues/[queueId]/join/route";
import { POST as leavePost } from "@/app/api/queues/[queueId]/leave/route";
import { GET as queuesGet } from "@/app/api/queues/route";
import { PATCH as serveUserPatch } from "@/app/api/serveUser/route";
import { DEMO_PASSWORD } from "./config";
import * as repo from "./repo";
import { resetStore } from "./store";

// End-to-end checks over the route handlers with the seeded demo accounts.
// Helpers call handlers directly (like teamRoutes.test.ts) because Vitest has no
// live HTTP server here. Admin create/edit/serve still use the legacy routes and
// the future DELETE handler is exercised through the same repo call it will use,
// because the new /api/queues admin handlers are still blocked (section E).

const jsonRequest = (body: unknown, cookie?: string) =>
  new Request("http://x/api", {
    method: "POST",
    body: JSON.stringify(body),
    headers: cookie ? { cookie } : {},
  });
const getRequest = (cookie?: string) =>
  new Request("http://x/api", { headers: cookie ? { cookie } : {} });
const queueContext = (queueId: string) => ({ params: Promise.resolve({ queueId }) });
const notificationContext = (id: string) => ({ params: Promise.resolve({ id }) });
const data = async (response: Response) => (await response.json()).data;

async function login(email: string): Promise<string> {
  const response = await loginPost(jsonRequest({ email, password: DEMO_PASSWORD }));
  expect(response.status).toBe(200);
  const setCookie = response.headers.get("set-cookie");
  expect(setCookie).toBeTruthy();
  return setCookie!.split(";")[0];
}

async function createQueue(queueId: string, orgId = "o1") {
  const response = await addQueuePost(
    jsonRequest({
      queueId,
      orgId,
      name: `Integration ${queueId}`,
      description: "Created by the demo flow test",
      expectedDurationMinutes: 10,
      priorityLevel: "LOW",
      maxCapacity: 5,
    })
  );
  expect(response.status).toBe(201);
}

beforeEach(() => resetStore());

describe("signed-out access", () => {
  it("rejects protected handlers and the shell sends visitors to registration", async () => {
    expect((await meGet(getRequest())).status).toBe(401);
    expect((await entriesGet(getRequest())).status).toBe(401);
    expect((await queuesGet(getRequest())).status).toBe(401);

    const shell = readFileSync(new URL("../../ui/AppShell.tsx", import.meta.url), "utf8");
    expect(shell).toMatch(/PUBLIC_ROUTES = \["\/", "\/home", "\/registration"\]/);
    expect(shell).toContain('router.replace("/registration")');
    expect(shell).toContain('AUTHENTICATED_HOME = "/user-dashboard"');
  });
});

describe("demo account session", () => {
  it("logs in with a seeded account and destroys the session on logout", async () => {
    const cookie = await login("owner@example.com");
    const me = await meGet(getRequest(cookie));
    expect(me.status).toBe(200);
    expect(await data(me)).toMatchObject({ email: "owner@example.com", role: "ADMIN" });

    const logout = await logoutPost(getRequest(cookie));
    expect(logout.status).toBe(200);
    expect(logout.headers.get("set-cookie")).toContain("Max-Age=0");
    expect((await meGet(getRequest(cookie))).status).toBe(401);
  });

  it("rejects a wrong password", async () => {
    const response = await loginPost(jsonRequest({ email: "sam@example.com", password: "wrong-password" }));
    expect(response.status).toBe(401);
  });
});

describe("queue flow with seeded users", () => {
  const queueId = "q-flow";

  it("joins, reports almost-ready, serves, and records history", async () => {
    await createQueue(queueId);
    const sam = await login("sam@example.com");
    const casey = await login("casey@example.com");

    const join = await joinPost(jsonRequest({}, sam), queueContext(queueId));
    expect(join.status).toBe(201);
    const joined = await data(join);
    expect(joined).toMatchObject({ position: 1, almostReady: true });
    expect(joined.entry).toMatchObject({ queueId, status: "WAITING" });

    const current = await data(await entriesGet(getRequest(sam)));
    expect(current.map((entry: any) => entry.entry.queueId)).toContain(queueId);

    // Casey joins behind Sam, then the first serve moves Sam into the current slot.
    expect((await joinPost(jsonRequest({}, casey), queueContext(queueId))).status).toBe(201);
    // The legacy serve route returns the entry directly instead of the { data } envelope.
    const firstServe = await serveUserPatch(jsonRequest({ queueId }));
    expect(firstServe.status).toBe(200);
    expect((await firstServe.json()).userId).toBe("u3");

    const historyBefore = await data(await historyGet(getRequest(sam)));
    expect(historyBefore.some((item: any) => item.entry.queueId === queueId)).toBe(false);

    // The second serve completes Sam and starts Casey.
    const secondServe = await serveUserPatch(jsonRequest({ queueId }));
    expect(secondServe.status).toBe(200);
    expect((await secondServe.json()).userId).toBe("u5");

    const historyAfter = await data(await historyGet(getRequest(sam)));
    const served = historyAfter.find((item: any) => item.entry.queueId === queueId);
    expect(served).toMatchObject({ outcome: "served" });
    expect(served.entry.status).toBe("COMPLETED");

    const notifications = await data(await notificationsGet(getRequest(sam)));
    expect(notifications.some((notification: any) => notification.message === "It's your turn!")).toBe(true);
  });

  it("leaves a waiting queue and refuses a duplicate join", async () => {
    await createQueue(queueId);
    const sam = await login("sam@example.com");
    expect((await joinPost(jsonRequest({}, sam), queueContext(queueId))).status).toBe(201);
    expect((await joinPost(jsonRequest({}, sam), queueContext(queueId))).status).toBe(409);

    const leave = await leavePost(jsonRequest({}, sam), queueContext(queueId));
    expect(leave.status).toBe(200);
    expect((await data(leave)).status).toBe("CANCELLED");
    const remaining = await data(await entriesGet(getRequest(sam)));
    expect(remaining.some((entry: any) => entry.entry.queueId === queueId)).toBe(false);
  });
});

describe("notification read flow", () => {
  it("marks one notification and then all notifications read", async () => {
    const sam = await login("sam@example.com");
    const before = await data(await notificationsGet(getRequest(sam)));
    const unread = before.find((notification: any) => !notification.isRead);
    expect(unread).toBeTruthy();

    const markOne = await notificationPatch(
      jsonRequest({ isRead: true }, sam),
      notificationContext(unread.notificationId)
    );
    expect(markOne.status).toBe(200);
    expect((await data(markOne)).isRead).toBe(true);

    const markAll = await markAllNotificationsReadPost(getRequest(sam));
    expect(markAll.status).toBe(200);
    expect((await data(markAll)).updated).toBeGreaterThan(0);
    const after = await data(await notificationsGet(getRequest(sam)));
    expect(after.every((notification: any) => notification.isRead)).toBe(true);
  });
});

describe("admin queue management", () => {
  const queueId = "q-admin";

  it("creates, edits, serves, removes, and deactivates a queue", async () => {
    const owner = await login("owner@example.com");
    await createQueue(queueId);

    const edit = await editQueuePatch(
      jsonRequest(
        {
          queueId,
          name: "Edited by integration test",
          description: "Updated",
          expectedDurationMinutes: 25,
          priorityLevel: "HIGH",
          maxCapacity: 8,
        },
        owner
      )
    );
    expect(edit.status).toBe(200);
    expect(await edit.json()).toMatchObject({ name: "Edited by integration test", maxCapacity: 8 });

    const sam = await login("sam@example.com");
    const join = await joinPost(jsonRequest({}, sam), queueContext(queueId));
    expect(join.status).toBe(201);
    const entryId = (await data(join)).entry.entryId;

    const serve = await serveUserPatch(jsonRequest({ queueId }, owner));
    expect(serve.status).toBe(200);
    expect((await serve.json()).userId).toBe("u3");

    // The future DELETE /api/queues/:queueId/entries/:entryId handler will use this repo call.
    const removed = repo.setEntryStatus(entryId, "REMOVED", new Date().toISOString());
    expect(removed?.status).toBe("REMOVED");
    const history = await data(await historyGet(getRequest(sam)));
    expect(history.find((item: any) => item.entry.entryId === entryId)).toMatchObject({ outcome: "removed" });

    // Deactivation is not exposed by the legacy route yet; the new PATCH uses updateQueue.
    expect(repo.updateQueue(queueId, { isActive: false })?.isActive).toBe(false);
    const listed = await data(await queuesGet(getRequest(owner)));
    expect(listed.some((queue: any) => queue.queueId === queueId)).toBe(false);
  });
});