/* eslint-disable @typescript-eslint/no-explicit-any */
import { beforeEach, describe, expect, it } from "vitest";
import { GET as healthGet } from "@/app/api/health/route";
import { SESSION_COOKIE } from "./config";
import { ApiError, created, fail, handle, ok, readJson } from "./http";
import { hashPassword, verifyPassword } from "./password";
import { getQueueRole, getAdminQueueIds, getOwnedOrgIds, requireOrgOwner, requireQueueAdmin } from "./access";
import {
  clearSessionCookie, createSession, getCurrentUser, getSessionToken,
  parseCookies, sessionCookie, toPublicUser,
} from "./auth";
import {
  countActiveEntries, entryWeight, estimateWaitMinutes, getPosition, getWaitingOrder, isAlmostReady,
} from "./queueLogic";
import * as repo from "./repo";
import { generateId, resetStore } from "./store";
import { parseBody, validate } from "./validation";

const req = (headers: Record<string, string> = {}) => new Request("http://x/api", { headers });
const body = async (r: Response) => (await r.json()) as any;

beforeEach(async () => {
  await resetStore();
});

describe("http", () => {
  it("wraps success and created", async () => {
    expect(await body(ok({ a: 1 }))).toEqual({ data: { a: 1 } });
    expect(created({}).status).toBe(201);
  });
  it("builds errors with optional fields", async () => {
    expect((await body(fail(400, "X", "m"))).error).toEqual({ code: "X", message: "m" });
    expect((await body(fail(400, "X", "m", { a: "b" }))).error.fields).toEqual({ a: "b" });
  });
  it("handle maps ApiError and unknown errors", async () => {
    const e = await handle(() => { throw new ApiError(404, "NOT_FOUND", "no"); })();
    expect(e.status).toBe(404);
    const spy = console.error; console.error = () => {};
    const u = await handle(() => { throw new Error("boom"); })();
    console.error = spy;
    expect(u.status).toBe(500);
    expect((await body(u)).error.code).toBe("INTERNAL_ERROR");
  });
  it("readJson rejects bad JSON", async () => {
    await expect(readJson(new Request("http://x", { method: "POST", body: "{" }))).rejects.toMatchObject({ code: "INVALID_JSON" });
    expect(await readJson(new Request("http://x", { method: "POST", body: '{"a":1}' }))).toEqual({ a: 1 });
  });
  it("health route works", async () => {
    expect(await body(await healthGet())).toEqual({ data: { status: "ok" } });
  });
});

describe("validation", () => {
  const rules = {
    name: { type: "string", maxLength: 5 },
    email: { type: "string", email: true, required: false },
    n: { type: "number", integer: true, min: 1, max: 9 },
    b: { type: "boolean", required: false },
    p: { type: "enum", values: ["LOW", "HIGH"] },
  } as const;
  it("accepts good input and trims", () => {
    const r = validate({ name: " ab ", n: 3, p: "LOW", email: "a@b.co", b: true }, rules);
    expect(r).toEqual({ ok: true, value: { name: "ab", n: 3, p: "LOW", email: "a@b.co", b: true } });
  });
  it("reports each bad field", () => {
    const r = validate({ name: "toolong", n: 1.5, p: "NO", email: "bad", b: "x" }, rules);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(Object.keys(r.fields).sort()).toEqual(["b", "email", "n", "name", "p"]);
  });
  it("checks min, max, type, and required", () => {
    const r = validate({ name: 5, n: 0 }, rules);
    if (!r.ok) { expect(r.fields.name).toMatch(/text/); expect(r.fields.n).toMatch(/at least/); expect(r.fields.p).toMatch(/required/); }
    const r2 = validate({ name: "a", n: 10, p: "LOW" }, rules);
    if (!r2.ok) expect(r2.fields.n).toMatch(/at most/);
    const r3 = validate({ name: "a", n: "x", p: "LOW" }, rules);
    if (!r3.ok) expect(r3.fields.n).toMatch(/number/);
    const r4 = validate({ name: "", n: 1, p: "LOW" }, { name: { type: "string", minLength: 2, required: false } });
    expect(r4.ok).toBe(true);
    const r5 = validate({ name: "a" }, { name: { type: "string", minLength: 2 } });
    expect(r5.ok).toBe(false);
  });
  it("rejects non-objects", () => {
    expect(validate([], rules).ok).toBe(false);
    expect(validate(null, rules).ok).toBe(false);
  });
  it("parseBody throws a 400 ApiError", () => {
    expect(() => parseBody({}, rules)).toThrowError(ApiError);
    expect(parseBody({ name: "a", n: 1, p: "LOW" }, rules)).toMatchObject({ name: "a" });
  });
});

describe("password", () => {
  it("hashes and verifies", () => {
    const h = hashPassword("secret123");
    expect(verifyPassword("secret123", h)).toBe(true);
    expect(verifyPassword("wrong", h)).toBe(false);
    expect(verifyPassword("x", null)).toBe(false);
    expect(verifyPassword("x", "nocolon")).toBe(false);
    expect(verifyPassword("x", "aa:")).toBe(false);
  });
});

describe("store", () => {
  it("seeds data, hashes demo passwords, and resets", async () => {
    expect((await repo.listUsers()).length).toBe(10);
    const sam = (await repo.findUserByEmail("SAM@example.com"))!;
    expect(verifyPassword("password123", sam.passwordHash)).toBe(true);
    await repo.updateProfile("u3", { fullName: "Changed" });
    await resetStore();
    expect((await repo.listUsers()).length).toBe(10);
    expect((await repo.findUserById("u3"))!.name).toBe("Sam Student");
    expect(generateId()).not.toBe(generateId());
  });
  it("keeps seed users with null passwordHash as null", async () => {
    expect((await repo.listUsers()).some((u) => u.passwordHash === null)).toBe(true);
  });
});

describe("auth", () => {
  it("parses cookies", () => {
    expect(parseCookies(null)).toEqual({});
    expect(parseCookies("a=1; b=2; junk; =x")).toEqual({ a: "1", b: "2" });
  });
  it("reads token from cookie or bearer header", () => {
    expect(getSessionToken(req())).toBeNull();
    expect(getSessionToken(req({ cookie: `${SESSION_COOKIE}=abc` }))).toBe("abc");
    expect(getSessionToken(req({ authorization: "Bearer tok" }))).toBe("tok");
    expect(getSessionToken(req({ authorization: "Bearer " }))).toBeNull();
    expect(getSessionToken(req({ authorization: "Basic x" }))).toBeNull();
  });
  it("rejects and deletes an expired session", async () => {
    const token = await createSession("u3");
    expect((await getCurrentUser(req({ cookie: `${SESSION_COOKIE}=${token}` })))?.userId).toBe("u3");
    await repo.insertSession("stale-token", "u3", new Date(Date.now() - 60_000).toISOString());
    expect(await getCurrentUser(req({ cookie: `${SESSION_COOKIE}=stale-token` }))).toBeNull();
    expect(await repo.sessionExists("stale-token")).toBe(false);
    // the row is physically gone, so the same token can be inserted again
    await repo.insertSession("stale-token", "u3", new Date(Date.now() + 60_000).toISOString());
    expect(await repo.sessionExists("stale-token")).toBe(true);
    expect(await getCurrentUser(req())).toBeNull();
    // a session for a user that does not exist is refused by the database (foreign key)
    await expect(repo.insertSession("ghost", "nobody", new Date().toISOString())).rejects.toThrow();
  });

  it("keeps a live session", async () => {
    const token = await createSession("u3");
    expect(await repo.sessionExists(token)).toBe(true);
  });
  it("never leaks passwordHash", async () => {
    const pub = toPublicUser((await repo.listUsers())[0]);
    expect("passwordHash" in pub).toBe(false);
  });
  it("builds cookies", () => {
    expect(sessionCookie("t")).toContain("HttpOnly");
    expect(clearSessionCookie()).toContain("Max-Age=0");
    const prev = process.env.NODE_ENV;
    (process.env as any).NODE_ENV = "production";
    expect(sessionCookie("t")).toContain("Secure");
    (process.env as any).NODE_ENV = prev;
  });
});

describe("access", () => {
  it("derives roles", async () => {
    expect(await getQueueRole("u1", "q1")).toBe("OWNER");
    expect(await getQueueRole("u2", "q1")).toBe("ADMIN");
    expect(await getQueueRole("u3", "q1")).toBe("USER");
    expect(await getQueueRole("u1", "nope")).toBe("USER");
    expect((await getOwnedOrgIds("u1")).length).toBeGreaterThan(0);
    expect((await getAdminQueueIds("u2")).length).toBeGreaterThan(0);
  });
  it("requireQueueAdmin enforces login, existence, and role", async () => {
    const as = async (id: string) => req({ authorization: `Bearer ${await createSession(id)}` });
    await expect(requireQueueAdmin(req(), "q1")).rejects.toThrowError(/log in/);
    await expect(requireQueueAdmin(await as("u2"), "nope")).rejects.toThrowError(/not found/);
    await expect(requireQueueAdmin(await as("u3"), "q1")).rejects.toThrowError(/permission/);
    expect((await requireQueueAdmin(await as("u2"), "q1")).role).toBe("ADMIN");
    expect((await requireQueueAdmin(await as("u1"), "q1")).role).toBe("OWNER");
  });
  it("requireOrgOwner enforces ownership", async () => {
    const as = async (id: string) => req({ authorization: `Bearer ${await createSession(id)}` });
    await expect(requireOrgOwner(await as("u1"), "nope")).rejects.toThrowError(/not found/);
    await expect(requireOrgOwner(await as("u2"), "o1")).rejects.toThrowError(/owner/);
    expect((await requireOrgOwner(await as("u1"), "o1")).organization.orgId).toBe("o1");
  });
});

describe("queueLogic", () => {
  const entryFor = async (userId: string, queueId: string) =>
    (await repo.listEntriesByQueue(queueId, ["WAITING", "SERVING"])).find((e) => e.userId === userId)!;
  it("orders by priority weight then join time", async () => {
    const order = (await getWaitingOrder("q1")).map((e) => e.userId);
    expect(order).toEqual(["u4", "u3", "u5", "u8", "u9"]);
    expect((await getWaitingOrder("q5")).map((e) => e.userId)).toEqual(["u8", "u9"]);
  });
  it("computes position, almost ready, and weight", async () => {
    const first = await entryFor("u4", "q1");
    expect(await getPosition(first)).toBe(1);
    expect(await isAlmostReady(first)).toBe(true);
    expect(await isAlmostReady(await entryFor("u9", "q1"))).toBe(false);
    expect(await entryWeight(first)).toBeGreaterThan(0);
    const serving = (await repo.listEntriesByQueue("q4", ["SERVING"]))[0];
    expect(await getPosition(serving)).toBeNull();
    expect(await isAlmostReady(serving)).toBe(false);
  });
  it("estimates wait and counts active entries", async () => {
    const q4 = (await repo.findQueue("q4"))!;
    const e = await entryFor("u4", "q4");
    expect(await estimateWaitMinutes(e, q4)).toBe(q4.expectedDurationMinutes);
    const q1 = (await repo.findQueue("q1"))!;
    expect(await estimateWaitMinutes(await entryFor("u3", "q1"), q1)).not.toBeNull();
    expect(await estimateWaitMinutes((await repo.listEntriesByQueue("q4", ["SERVING"]))[0], q4)).toBeNull();
    expect(await countActiveEntries("q1")).toBeGreaterThan(0);
  });
  it("ignores unknown roles in weight", async () => {
    const e = { ...(await entryFor("u3", "q1")), roleIds: ["nope"] };
    expect(await entryWeight(e)).toBe(0);
  });
});