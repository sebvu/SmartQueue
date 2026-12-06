/* eslint-disable @typescript-eslint/no-explicit-any */
import { beforeEach, describe, expect, it } from "vitest";
import { POST as organizationsPost } from "@/app/api/organizations/route";
import { createSession } from "./auth";
import { buildSession } from "./sessionService";
import { resetStore } from "./store";

// Tests for creating an organization through the API.
const USER = "u3"; // Sam Student: an ordinary account

const as = async (userId: string | null, body: unknown = {}) =>
  new Request("http://x/api/organizations", {
    method: "POST",
    headers: {
      ...(userId ? { authorization: `Bearer ${await createSession(userId)}` } : {}),
      "content-type": "application/json",
    },
    body: JSON.stringify(body),
  });
const json = async (r: Response) => (await r.json()) as any;

beforeEach(async () => {
  await resetStore();
});

describe("POST /api/organizations", () => {
  it("needs login (401)", async () => {
    expect((await organizationsPost(await as(null, { name: "Campus Robotics" }))).status).toBe(401);
  });

  it("rejects a blank name with a field error (400)", async () => {
    const res = await organizationsPost(await as(USER, { name: "   " }));
    expect(res.status).toBe(400);
    expect((await json(res)).error.fields.name).toBeTruthy();
  });

  it("creates an organization owned by the caller (201)", async () => {
    const res = await organizationsPost(await as(USER, { name: "Campus Robotics" }));
    expect(res.status).toBe(201);
    expect((await json(res)).data.ownerId).toBe(USER);

    const organizations = (await buildSession(USER)).organizations;
    expect(organizations).toContainEqual(expect.objectContaining({ name: "Campus Robotics", role: "OWNER" }));
  });
});