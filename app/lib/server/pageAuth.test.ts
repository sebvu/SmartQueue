import { beforeEach, expect, it, vi } from "vitest";
import { createSession } from "./auth";
import { SESSION_COOKIE } from "./config";
import { resetStore } from "./store";

const jar = new Map<string, string>();
vi.mock("next/headers", () => ({
  cookies: async () => ({ get: (k: string) => (jar.has(k) ? { value: jar.get(k)! } : undefined) }),
}));
vi.mock("next/navigation", () => ({
  redirect: (to: string) => {
    throw Object.assign(new Error("REDIRECT"), { to });
  },
}));

import { getUserFromCookies, ensureSession, requireUserFromCookies } from "./pageAuth";

beforeEach(async () => {
  await resetStore();
  jar.clear();
});

it("returns the user behind a valid cookie", async () => {
  jar.set(SESSION_COOKIE, await createSession("u3"));
  expect((await getUserFromCookies())?.userId).toBe("u3");
});

it("returns null without a cookie and redirects from ensureSession", async () => {
  expect(await getUserFromCookies()).toBeNull();
  jar.set(SESSION_COOKIE, "");
  expect(await getUserFromCookies()).toBeNull();
  await expect(ensureSession()).rejects.toMatchObject({ to: "/home" });
});

it("rejects with 401 when there is no session", async () => {
  await expect(requireUserFromCookies()).rejects.toMatchObject({
    status: 401,
    code: "UNAUTHENTICATED",
  });
  jar.set(SESSION_COOKIE, await createSession("u3"));
  expect((await requireUserFromCookies()).userId).toBe("u3");
});