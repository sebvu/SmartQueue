# Phase 1 — Session guard and snapshot: Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Put every product screen behind a server-checked session, remove the sample-data flash from identity screens, and make one server-built snapshot the client's only identity source.

**Architecture:** Public and product pages split into route groups with server layouts. The product layout resolves the session from the cookie, redirects when absent, builds a snapshot service-side, and hands it to a `SessionProvider`. Consumers read the provider instead of fetching.

**Tech Stack:** Next.js 16 App Router (route groups, async `cookies()`, `redirect()`), React 19 context, SQLite via `better-sqlite3`, Vitest.

**Spec:** `/home/Jester/.plannotator/plans/session-guard-organizations-an-2026-12-04-approved.md` — sections "Session", "Protected `(app)` layout", "Public `(public)` layout".

**Depends on:** phase 0 (skeleton + footer work) being merged.

## Global Constraints

- SQL only in `app/lib/server/repo.ts`; logic in services; routes stay thin.
- Success `{ data }` via `ok()`/`created()`; failures `ApiError`; always `handle()`.
- Never return a `User`; always `toPublicUser()`.
- Route handlers keep using `requireUser(request)` so bearer tokens keep working; only server components use the cookie helpers.
- Dynamic params are `Promise`; type contexts and `await ctx.params`.
- `docs/schema.sql` must equal `app/lib/server/schema.ts` after line-ending normalisation.
- Keep the sample fallback behind a resolved session.
- Verification per task: `npx next typegen` → `npx tsc --noEmit` → targeted test → `npm run lint` (baseline 5 errors, 10 warnings) → screenshots for UI tasks.
- Commit after each task.

## Review Focus

- A request with a valid cookie but a session row past `expires_at`: must redirect to `/home`, and the row must be deleted rather than reused.
- A signed-out deep link to any product route, including a nested one: `/home`, not a shell skeleton and not sample data.
- Back/forward after logout: the cached page must not render a stale snapshot.
- A signed-in visit to `/home` or `/registration`: `/user-dashboard`, once, with no self-redirect loop.
- `?next=` on `/registration` set to `//evil.example` or `https://evil.example`: must stay on origin.

---

### Task 1: Expire sessions in the database

**Files:**
- Modify: `app/lib/server/config.ts:4-5`
- Modify: `app/lib/server/schema.ts:132-138` (session table)
- Modify: `docs/schema.sql` (copy of the same block)
- Modify: `app/lib/server/repo.ts:116-133`
- Test: `app/lib/server/foundation.test.ts:129-140`

**Interfaces:**
- Produces: `repo.insertSession(token: string, userId: string, expiresAt: string): void` and `repo.findUserBySession(token: string): User | null` that ignores and prunes expired rows.
- Produces: `config.SESSION_MAX_AGE_SECONDS` stays the single source of the lifetime.

- [ ] **Step 1: Write the failing test**

In `foundation.test.ts`, replace the session case with:

```ts
it("rejects and deletes an expired session", () => {
  const token = createSession("u3");
  expect(getCurrentUser(req({ cookie: `${SESSION_COOKIE}=${token}` }))?.userId).toBe("u3");
  repo.insertSession("stale-token", "u3", new Date(Date.now() - 60_000).toISOString());
  expect(getCurrentUser(req({ cookie: `${SESSION_COOKIE}=stale-token` }))).toBeNull();
  expect(repo.sessionExists("stale-token")).toBe(false);
});

it("keeps a live session", () => {
  const token = createSession("u3");
  expect(repo.sessionExists(token)).toBe(true);
});
```

- [ ] **Step 2: Run it and watch it fail**

Run: `npx vitest run app/lib/server/foundation.test.ts -t "session"`
Expected: FAIL — `repo.sessionExists` is not a function, and the stale token still resolves.

- [ ] **Step 3: Add the column and the queries**

Schema block becomes:

```sql
CREATE TABLE IF NOT EXISTS session (
  token      TEXT PRIMARY KEY,
  user_id    TEXT NOT NULL REFERENCES user_credentials(user_id) ON DELETE CASCADE,
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL
);
```

`repo.insertSession(token, userId, expiresAt)` writes all four. `findUserBySession` adds `AND s.expires_at > ?` with `new Date().toISOString()`; on a miss it runs `DELETE FROM session WHERE expires_at <= ?` before returning null. Add:

```ts
export function sessionExists(token: string): boolean;
```

returning whether a live row exists. Update `auth.createSession` to compute `new Date(Date.now() + SESSION_MAX_AGE_SECONDS * 1000).toISOString()` and pass it.

- [ ] **Step 4: Copy the schema**

Copy the session block into `docs/schema.sql` byte-for-byte. Delete `data/smartqueue.db*` so the new column exists locally.

- [ ] **Step 5: Run the tests**

Run: `npx vitest run app/lib/server/foundation.test.ts`
Expected: PASS, including the schema-parity test.

- [ ] **Step 6: Commit**

```bash
git add app/lib/server/config.ts app/lib/server/schema.ts docs/schema.sql app/lib/server/repo.ts app/lib/server/auth.ts app/lib/server/foundation.test.ts
git commit -m "feat(auth): expire sessions after one day"
```

---

### Task 2: Cookie-based guard for server components

**Files:**
- Create: `app/lib/server/pageAuth.ts`
- Test: `app/lib/server/pageAuth.test.ts`

**Interfaces:**
- Produces: `getUserFromCookies(): Promise<User | null>`, `ensureSession(): Promise<User>`, `requireUserFromCookies(): Promise<User>`.
- Consumes: `repo.findUserBySession`, `SESSION_COOKIE`.

- [ ] **Step 1: Write the failing test**

`pageAuth.test.ts` (mock the cookie store; Vitest cannot run `cookies()` directly without a request scope, so wrap the module):

```ts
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
```

- [ ] **Step 2: Run it and watch it fail**

Run: `npx vitest run app/lib/server/pageAuth.test.ts`
Expected: FAIL — module not found.

- [ ] **Step 3: Implement the module**

```ts
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { SESSION_COOKIE } from "./config";
import { ApiError } from "./http";
import * as repo from "./repo";
import type { User } from "./types";

export async function getUserFromCookies(): Promise<User | null> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  return token ? repo.findUserBySession(token) : null;
}

export async function ensureSession(): Promise<User> {
  const user = await getUserFromCookies();
  if (!user) redirect("/home");
  return user;
}

export async function requireUserFromCookies(): Promise<User> {
  const user = await getUserFromCookies();
  if (!user) throw new ApiError(401, "UNAUTHENTICATED", "Please log in to continue.");
  return user;
}
```

- [ ] **Step 4: Run the test**

Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add app/lib/server/pageAuth.ts app/lib/server/pageAuth.test.ts
git commit -m "feat(auth): add a cookie guard for server components"
```

---

### Task 3: Build the session snapshot

**Files:**
- Modify: `app/lib/server/repo.ts` (add `countUnreadNotifications`, `listOrganizationsByIds`, `listAdminQueueOrgs`)
- Create: `app/lib/server/sessionService.ts`
- Create: `app/api/auth/session/route.ts`
- Test: `app/lib/server/sessionService.test.ts`

**Interfaces:**
- Produces: `sessionService.buildSession(userId: string): SessionSnapshot` and the `SessionSnapshot` type.
- Produces: `GET /api/auth/session` → `{ data: SessionSnapshot }` or 401.
- Consumes: `getMyCurrentEntries`, `getMyProfile`, `listOwnedOrgIds`, `listAdminQueueIds`.

```ts
export type SessionSnapshot = {
  user: PublicUser;
  profile: UserProfile;
  activeEntries: MyEntry[];
  unreadCount: number;
  canManage: boolean;
  organizations: { orgId: string; name: string; role: "OWNER" | "ADMIN"; adminQueueIds: string[] }[];
};
```

- [ ] **Step 1: Write the failing test**

```ts
it("composes identity, profile, entries, unread count, and affiliations", () => {
  const snap = buildSession("u3");
  expect(snap.user.email).toBe("sam@example.com");
  expect(snap.profile.fullName).toBe("Sam Student");
  expect(snap.activeEntries.every((e) => e.entry.userId === "u3")).toBe(true);
  expect(snap.unreadCount).toBeGreaterThan(0);
  expect(snap.canManage).toBe(false);
  expect(snap.organizations).toEqual([]);
});

it("reports management only for owned orgs and administered queues", () => {
  const owner = buildSession("u1");
  expect(owner.canManage).toBe(true);
  expect(owner.organizations[0]).toMatchObject({ orgId: "o1", role: "OWNER" });
  const admin = buildSession("u2");
  expect(admin.canManage).toBe(true);
  expect(admin.organizations.every((o) => o.role === "ADMIN")).toBe(true);
  expect(admin.organizations.flatMap((o) => o.adminQueueIds).sort()).toEqual(["q1", "q2", "q4"]);
});
```

- [ ] **Step 2: Run it and watch it fail**

Run: `npx vitest run app/lib/server/sessionService.test.ts`
Expected: FAIL — module not found.

- [ ] **Step 3: Implement**

`countUnreadNotifications(userId)` counts `notification` rows where `status = 'SENT'`. `listOrganizationsByIds(ids)` returns `{ orgId, name }[]`. `listAdminQueueOrgs(userId)` joins `admin_permission` to `service` and returns `{ orgId, name, queueId }[]` so administered queues can be grouped by org without a second round trip.

`buildSession` composes the snapshot, sorts `activeEntries` by the rank `SERVING` (0) < `FIRST_IN_LINE` (1) < everything else (2), then by position ascending, then `joinedAt`. Owned orgs come first with `role: "OWNER"` and no `adminQueueIds`; then one entry per org holding administered queues, with `role: "ADMIN"`. `canManage` is `organizations.length > 0`.

The route:

```ts
export const GET = handle((request: Request) => ok(buildSession(requireUser(request).userId)));
```

- [ ] **Step 4: Run the tests**

Expected: PASS. Then hit the route with and without a bearer token and confirm 200/401.

- [ ] **Step 5: Commit**

```bash
git add app/lib/server/repo.ts app/lib/server/sessionService.ts app/api/auth/session/route.ts app/lib/server/sessionService.test.ts
git commit -m "feat(auth): add the session snapshot endpoint"
```

---

### Task 4: SessionProvider and a 401-aware client

**Files:**
- Create: `app/lib/SessionContext.tsx`
- Modify: `app/lib/api.ts` (add `apiRequest`-style status return already present — confirm and reuse)
- Test: `app/lib/server/sessionService.test.ts` (no client-render test harness exists; provider behaviour is covered in Task 7's browser pass)

**Interfaces:**
- Produces: `SessionProvider({ initial, children })` and `useSession(): { session: SessionSnapshot; refresh: () => Promise<void> }`.
- `refresh()` re-fetches `/api/auth/session`; on 401 it `router.replace("/home")` and keeps the last snapshot.

- [ ] **Step 1: Write the provider**

```tsx
"use client";
// useRouter, useState, useCallback, createContext, useContext
// session state starts at `initial`; refresh() fetches with credentials: "same-origin"
// and replaces the state only on 200. 401 => router.replace("/home").
```

`useSession` throws a clear error outside the provider.

- [ ] **Step 2: Confirm the 401 path by hand**

Log in, copy the cookie value into a scratch file, log out in another tab, then in the first tab call `refresh()` from devtools-driven UI (the header retry once Task 6 adds it). Expected: URL becomes `/home`, no console error.

- [ ] **Step 3: Commit**

```bash
git add app/lib/SessionContext.tsx
git commit -m "feat(auth): add the session provider"
```

---

### Task 5: Split public and product routes

**Files:**
- Create: `app/(public)/layout.tsx`, `app/(app)/layout.tsx`
- Move: `app/home/page.tsx` → `app/(public)/home/page.tsx`
- Move: `app/registration/page.tsx` → `app/(public)/registration/page.tsx`
- Move: `app/{user-dashboard,join-queue,queue-status,history,notifications,profile,admin-dashboard}/` → `app/(app)/…`
- Create: `app/ui/registration/registration-form.tsx`
- Modify: `app/(public)/registration/page.tsx`
- Modify: `app/ui/registration/{login.tsx,register.tsx}`
- Delete: none

**Interfaces:**
- Consumes: `ensureSession`, `getUserFromCookies`, `buildSession`, `SessionProvider`.
- Produces: `(app)` layout props `{ children: React.ReactNode }`; `RegistrationForm({ next }: { next: string })`.

- [ ] **Step 1: Create the public layout**

Server component: if `await getUserFromCookies()` exists → `redirect("/user-dashboard")`; render `<StandaloneHeader />` then `{children}`.

- [ ] **Step 2: Create the product layout**

```tsx
export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await ensureSession();
  const snapshot = buildSession(user.userId);
  return (
    <SessionProvider initial={snapshot}>
      <AppShell>{children}</AppShell>
    </SessionProvider>
  );
}
```

`AppShell` keeps its own client state. Providers move here: root layout drops `NotificationProvider`, `QueueProvider`, and `Toast`; this layout adds `<NotificationProvider><QueueProvider>…</QueueProvider></NotificationProvider>` inside `SessionProvider`.

- [ ] **Step 3: Move the pages, add the per-page guard, fix imports**

`git mv` each directory. Relative imports gain one `../` level; `@/` imports are unchanged. Drop `<AppShell>` and `StandaloneHeader` wrappers; keep `<main>`.

Every product page must call `await ensureSession()` itself, so a client page splits into a server shell plus a client body:

- Rename `page.tsx` to `page-client.tsx` (keeping `"use client"`) for `user-dashboard`, `join-queue`, `queue-status`, `history`, `notifications`, `profile`, and the new `admin-dashboard` redirect is exempt.
- New `page.tsx` per route, identical in shape:

```tsx
import PageClient from "./page-client";

export default async function Page() {
  await ensureSession();
  return <PageClient />;
}
```

- `profiles`'s `notFound()` case and any `searchParams` use stay in the client file; pages that later need server fetches (phase 2) may move the call into `page.tsx` directly.

- [ ] **Step 4: Registration `next`**

`app/(public)/registration/page.tsx` becomes:

```tsx
export default async function RegistrationPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const raw = (await searchParams).next ?? "";
  const next = /^\/(?!\/)/.test(raw) ? raw : "/user-dashboard";
  return <RegistrationForm next={next} />;
}
```

`registration-form.tsx` holds the existing `mode` state and renders `Login`/`Register` with a new required `next` prop. Both components replace `router.push("/home")` with `router.push(next)`.

- [ ] **Step 5: Admin redirect**

`app/(app)/admin-dashboard/page.tsx` becomes `export default function Page() { permanentRedirect("/organizations"); }`.

- [ ] **Step 6: Verify the boundary by hand**

Signed out: `/`, `/home`, `/registration` render; every product URL redirects to `/home`; `/registration?next=/history` keeps `next` through to a successful login. Signed in: `/home` and `/registration` redirect to `/user-dashboard`; product pages render.

- [ ] **Step 7: Typecheck and commit**

```bash
npx next typegen && npx tsc --noEmit
git add -A app
git commit -m "feat(auth): gate product routes behind the session"
```

---

### Task 6: Read identity from the snapshot

**Files:**
- Modify: `app/ui/UserAvatar.tsx`, `app/ui/NotificationBell.tsx`
- Modify: `app/lib/QueueContext.tsx`, `app/lib/NotificationContext.tsx`
- Modify: `app/profile/page.tsx`
- Modify: `app/ui/AppHeader.tsx` (quiet retry)
- Modify: `app/user-dashboard/page.tsx`, `app/queue-status/page.tsx`, `app/join-queue/page.tsx`

**Interfaces:**
- Consumes: `useSession()`.
- Produces: `QueueContext` seeds from `session.activeEntries`; `NotificationBell` badge from `session.unreadCount`.

- [ ] **Step 1: Avatar and bell**

Delete both identity fetches. `UserAvatar` reads `session.user.name`; `NotificationBell` reads `session.unreadCount`.

- [ ] **Step 2: Groups**

`QueueContext` initialises from `useSession().session.activeEntries`, drops the mount fetch, and calls `refresh()` after `joinQueue`/`leaveQueue`. `NotificationContext` drops its mount fetch, seeds from the snapshot's `unreadCount` for the badge, keeps its own list fetch for rows, and calls `refresh()` after mark-read.

- [ ] **Step 3: Profile**

Render name, email, phone, preferences from `session.profile`; remove the render-time `fetch` in `useEffect`. `PATCH` stays, followed by `refresh()`.

- [ ] **Step 4: Dashboard, status, join**

Delete `useCurrentEntry`; read `session.activeEntries`. Keep `mockServices` for the static service list until phase 2 adds org grouping. Remove the `mockQueueEntry` initial state so no sample entry paints.

- [ ] **Step 5: Quiet retry**

In `AppHeader`, add a 44px icon button shown only when the last `refresh()` failed; label "Retry loading your data"; click calls `refresh()`.

- [ ] **Step 6: Focus refresh**

In `SessionProvider`, add a `focus` listener calling `refresh()`; `QueueProvider` does the same for `activeEntries`.

- [ ] **Step 7: Verify**

At 1440 and 320, both themes: no sample values at any point during a throttled load of `/user-dashboard` or `/profile`; the bell badge matches the unread count; joining updates the dashboard without a manual reload.

- [ ] **Step 8: Commit**

```bash
git add -A app
git commit -m "refactor(ui): read identity and queue state from the session snapshot"
```

---

### Task 7: Phase gate

- [ ] **Step 1:** `npx next typegen && npx tsc --noEmit && npm test && npm run lint` — clean, 100 passing, 5 errors / 10 warnings.
- [ ] **Step 2:** `npm run build` — succeeds, only the known `/profile` `ERR_INVALID_URL` log.
- [ ] **Step 3:** Screenshot every route at 320/768/1440 both themes; overflow sweep clean.
- [ ] **Step 4:** Commit fixes and report `git log --oneline -8`.