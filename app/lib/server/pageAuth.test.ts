import { beforeEach, describe, expect, it, vi } from "vitest";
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

import { getUserFromCookies, ensureSession } from "./pageAuth";

beforeEach(() => { resetStore(); jar.clear(); });

it("returns the user behind a valid cookie", async () => {
  jar.set(SESSION_COOKIE, createSession("u3"));
  expect((await getUserFromCookies())?.userId).toBe("u3");
});

it("returns null without a cookie and redirects from ensureSession", async () => {
  expect(await getUserFromCookies()).toBeNull();
  await expect(ensureSession()).rejects.toMatchObject({ to: "/home" });
});