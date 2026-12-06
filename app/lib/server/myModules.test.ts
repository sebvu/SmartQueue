/* eslint-disable @typescript-eslint/no-explicit-any */
import { beforeEach, describe, expect, it } from "vitest";
import { GET as entriesGet } from "@/app/api/me/entries/route";
import { GET as historyGet } from "@/app/api/me/history/route";
import { GET as listGet } from "@/app/api/me/notifications/route";
import { PATCH as markPatch } from "@/app/api/me/notifications/[id]/route";
import { POST as readAllPost } from "@/app/api/me/notifications/read-all/route";
import { createSession } from "./auth";
import { getMyCurrentEntries, getMyHistory, toMyEntry } from "./myEntriesService";
import { addNotification, listNotifications, markAllNotificationsRead, setNotificationRead } from "./notificationService";
import * as repo from "./repo";
import { resetStore } from "./store";

const as = async (userId: string, init: RequestInit = {}) =>
  new Request("http://x/api", {
    ...init,
    headers: { authorization: `Bearer ${await createSession(userId)}`, "content-type": "application/json" },
  });
const json = async (r: Response) => (await r.json()) as any;
const ctx = (id: string) => ({ params: Promise.resolve({ id }) });

beforeEach(async () => {
  await resetStore();
});

describe("notificationService", () => {
  it("lists only my notifications, newest first", async () => {
    const list = await listNotifications("u3");
    expect(list.map((n) => n.notificationId)).toEqual(["n4", "n2", "n1", "n3"]);
    expect(list.every((n) => n.userId === "u3")).toBe(true);
    expect(await listNotifications("u2")).toEqual([]);
  });
  it("marks one notification read or unread", async () => {
    expect((await setNotificationRead("u3", "n2", true)).isRead).toBe(true);
    expect((await setNotificationRead("u3", "n2", false)).isRead).toBe(false);
  });
  it("404s for missing or someone else's notification", async () => {
    await expect(setNotificationRead("u3", "nope", true)).rejects.toThrowError(/not found/);
    await expect(setNotificationRead("u3", "n5", true)).rejects.toThrowError(/not found/);
    expect((await repo.findNotification("u4", "n5"))!.isRead).toBe(true);
  });
  it("marks all read and counts what changed", async () => {
    expect(await markAllNotificationsRead("u3")).toEqual({ updated: 2 });
    expect(await markAllNotificationsRead("u3")).toEqual({ updated: 0 });
    expect((await repo.findNotification("u4", "n6"))!.isRead).toBe(false);
  });
  it("addNotification creates an unread one for the user", async () => {
    const n = await addNotification("u3", "e1", "STATUS_CHANGE", "Hello");
    expect(n.isRead).toBe(false);
    expect((await listNotifications("u3"))[0].notificationId).toBe(n.notificationId);
    expect((await addNotification("u3", null, "QUEUE_UPDATE", "x")).entryId).toBeNull();
  });
});

describe("myEntriesService", () => {
  it("returns current entries with position and wait", async () => {
    const entries = await getMyCurrentEntries("u3");
    expect(entries.map((e) => e.entry.entryId)).toEqual(["e15", "e1"]);
    const advising = entries.find((e) => e.entry.entryId === "e1")!;
    expect(advising.position).toBe(2);
    expect(advising.almostReady).toBe(true);
    expect(advising.queue?.name).toBeTruthy();
    expect(advising.estimatedWaitMinutes).toBeGreaterThan(0);
  });
  it("shows the person being served with no position", async () => {
    const serving = (await getMyCurrentEntries("u9")).find((e) => e.entry.status === "SERVING")!;
    expect(serving.position).toBeNull();
    expect(serving.almostReady).toBe(false);
    expect(serving.estimatedWaitMinutes).toBeNull();
  });
  it("treats FIRST_IN_LINE as position 1 and handles a missing queue", async () => {
    await repo.setEntryStatus("e1", "FIRST_IN_LINE");
    const mine = (await getMyCurrentEntries("u3")).find((x) => x.entry.entryId === "e1")!;
    expect(mine.position).toBe(1);
    expect(mine.almostReady).toBe(true);
    // an entry whose queue is not in the database (the database itself would not allow one)
    const orphan = await toMyEntry({ ...mine.entry, queueId: "gone" });
    expect(orphan.queue).toBeNull();
    expect(orphan.estimatedWaitMinutes).toBeNull();
  });
  it("returns history, latest first, with outcomes", async () => {
    const history = await getMyHistory("u3");
    expect(history.map((h) => [h.entry.entryId, h.outcome])).toEqual([
      ["e4", "served"],
      ["e5", "left"],
      ["e6", "removed"],
    ]);
    expect(history[0].queue?.name).toBeTruthy();
  });
  it("gives nothing to a user with no entries", async () => {
    expect(await getMyCurrentEntries("u2")).toEqual([]);
    expect(await getMyHistory("u2")).toEqual([]);
  });
});

describe("/api/me routes", () => {
  it("require login", async () => {
    const anon = new Request("http://x/api");
    for (const res of [await entriesGet(anon), await historyGet(anon), await listGet(anon), await readAllPost(anon)]) {
      expect(res.status).toBe(401);
      expect((await json(res)).error.code).toBe("UNAUTHENTICATED");
    }
    const patch = await markPatch(new Request("http://x", { method: "PATCH", body: "{}" }), ctx("n1"));
    expect(patch.status).toBe(401);
  });
  it("GET entries and history", async () => {
    const e = await json(await entriesGet(await as("u3")));
    expect(e.data).toHaveLength(2);
    const h = await json(await historyGet(await as("u3")));
    expect(h.data).toHaveLength(3);
  });
  it("GET notifications", async () => {
    const res = await json(await listGet(await as("u3")));
    expect(res.data).toHaveLength(4);
  });
  it("PATCH marks read, validates the body, and 404s for others", async () => {
    const ok = await markPatch(await as("u3", { method: "PATCH", body: JSON.stringify({ isRead: true }) }), ctx("n2"));
    expect(ok.status).toBe(200);
    expect((await json(ok)).data.isRead).toBe(true);
    const bad = await markPatch(await as("u3", { method: "PATCH", body: JSON.stringify({}) }), ctx("n2"));
    expect(bad.status).toBe(400);
    expect((await json(bad)).error.fields.isRead).toBeTruthy();
    const badJson = await markPatch(await as("u3", { method: "PATCH", body: "{" }), ctx("n2"));
    expect((await json(badJson)).error.code).toBe("INVALID_JSON");
    const other = await markPatch(await as("u3", { method: "PATCH", body: JSON.stringify({ isRead: true }) }), ctx("n5"));
    expect(other.status).toBe(404);
  });
  it("POST read-all", async () => {
    const res = await json(await readAllPost(await as("u3", { method: "POST" })));
    expect(res.data).toEqual({ updated: 2 });
  });
});