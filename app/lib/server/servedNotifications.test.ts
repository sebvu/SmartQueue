import { beforeEach, describe, expect, it } from "vitest";
import { PATCH as serveUserPatch } from "@/app/api/serveUser/route";
import { createSession } from "./auth";
import { listNotifications } from "./notificationService";
import * as repo from "./repo";
import { resetStore } from "./store";

const req = async (body: unknown) =>
  new Request("http://x/api/serveUser", {
    method: "PATCH",
    // u1 owns the organization, so it may serve the next person.
    headers: { "content-type": "application/json", authorization: `Bearer ${await createSession("u1")}` },
    body: JSON.stringify(body),
  });

beforeEach(async () => {
  await resetStore();
});

describe("served user notifications", () => {
  it("notifies the person being served", async () => {
    const res = await serveUserPatch(await req({ queueId: "q1" }));

    expect(res.status).toBe(200);

    const { serving: served } = await res.json();

    const notification = (await listNotifications(served.userId)).find(
      (n) => n.entryId === served.entryId && n.message === "It's your turn!"
    );

    expect(notification).toBeDefined();
  });

  it("notifies the person now at position 2", async () => {
    const res = await serveUserPatch(await req({ queueId: "q1" }));

    expect(res.status).toBe(200);

    const secondWaiting = (await repo.listWaitingOrdered("q1"))[1];

    expect(secondWaiting).toBeDefined();

    const notification = (await listNotifications(secondWaiting.userId)).find(
      (n) =>
        n.entryId === secondWaiting.entryId &&
        n.message === "You're almost up!"
    );

    expect(notification).toBeDefined();
  });
});