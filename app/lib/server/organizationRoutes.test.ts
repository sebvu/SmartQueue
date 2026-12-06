/* eslint-disable @typescript-eslint/no-explicit-any */
import { beforeEach, describe, expect, it } from "vitest";
import { POST as organizationsPost } from "@/app/api/organizations/route";
import { createSession } from "./auth";
import { LIMITS } from "./config";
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
    const body = await json(res);
    expect(body.error.code).toBe("VALIDATION_ERROR");
    expect(body.error.fields.name).toBeTruthy();
  });

  it("creates an organization owned by the caller (201)", async () => {
    const res = await organizationsPost(await as(USER, { name: "Campus Robotics" }));
    expect(res.status).toBe(201);
    const data = (await json(res)).data;
    expect(data.ownerId).toBe(USER);
    expect(data.name).toBe("Campus Robotics");

    const organizations = (await buildSession(USER)).organizations;
    expect(organizations).toContainEqual(expect.objectContaining({ name: "Campus Robotics", role: "OWNER" }));
  });

  it("accepts a 100-character trimmed name with trailing spaces", async () => {
    const name = "x".repeat(LIMITS.nameMax);
    const res = await organizationsPost(await as(USER, { name: `${name}  ` }));
    expect(res.status).toBe(201);
    expect((await json(res)).data.name).toBe(name);
  });
});
