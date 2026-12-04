# Phase 2–4 — Organizations, invitations, and multi-queue: Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Owners create organizations and queues, invite booth admins by link, and people wait in several booths of one event up to its cap.

**Architecture:** Ownership lives in `organization.owner_id`; booth rights live in `admin_permission`. Every nested route resolves `orgId` + `queueId` through one helper that 404s on a mismatch. Invitations are stored tokens with expiry and revocation. Caps are enforced in `joinQueue`.

**Tech Stack:** Next.js 16 App Router, SQLite/`better-sqlite3`, Vitest, CSS Modules.

**Spec:** `/home/Jester/.plannotator/plans/session-guard-organizations-an-2026-12-04-approved.md` — sections "Data model", "Organizations", "Invitations", "Joining", "Routes and UI".

**Depends on:** phase 1 (route groups, snapshot, `pageAuth`).

## Global Constraints

- SQL only in `repo.ts`; services hold logic; routes thin; `handle()`, `ok()`/`created()`, `ApiError`.
- Access always re-checked server-side with `requireOrgOwner` / `requireOrgQueueAdmin`; a layout redirect is never the only check.
- `queueId` must belong to `orgId` in every nested route; 404 otherwise.
- New UI follows the BEM contract, bracket access, 44px targets, both themes, 320/768/1440.
- No new dependencies. No invitation email.
- `docs/schema.sql` mirrors `schema.ts`; `TABLES_IN_DROP_ORDER` gains `invitation` before `queue`.
- Verification per task: typegen → typecheck → targeted test → lint (baseline 5/10) → screenshots for UI tasks.
- Commit after each task.

## Review Focus

- An admin of `o1`'s queue opens `/organizations/o2/queues/{o1-queue}/admin-dashboard`: must 404, not render under the wrong org.
- Creating the 4th active entry in one org with a cap of 3: 409 naming the cap; a deactivated queue must not hold a slot.
- Accepting an invite while already an admin, or as the owner: success with no duplicate row.
- An invite link opened while signed out, then after signing in: the token survives the auth round trip and still accepts.
- Revoking an invite, or letting it pass 7 days: accept refuses with the named state, and the owner's list shows which.

---

### Task 1: Organization and invitation schema, types, and repo

**Files:**
- Modify: `app/lib/server/schema.ts:46-52` (organization), `:130-145` (add `invitation`)
- Modify: `docs/schema.sql`
- Modify: `app/lib/server/schema.ts` `TABLES_IN_DROP_ORDER`
- Modify: `app/lib/server/types.ts:46-52`
- Modify: `app/lib/server/config.ts` (LIMITS)
- Modify: `app/lib/server/repo.ts` (organization CRUD, queue delete, cap counts, invitation CRUD)
- Test: `app/lib/server/database.test.ts`

**Interfaces:**
- Produces: `Organization` gains `perUserQueueLimit: number` and `archivedAt: string | null`.
- Produces repo functions: `insertOrganization(org)`, `updateOrganization(orgId, changes)`, `archiveOrganization(orgId, at)`, `listOrganizationsByOwner(userId)`, `listQueuesByOrg(orgId)`, `deleteQueue(queueId)`, `countActiveEntriesInOrg(orgId)`, `countActiveEntriesForUserInOrg(userId, orgId)`. (`listOrganizationsByIds` and `listAdminQueueOrgs` already exist from phase 1.)
- Produces repo invitation functions: `insertInvitation(inv)`, `findInvitationByToken(token)`, `findInvitation(invitationId)`, `listInvitationsByQueue(queueId)`, `revokeInvitation(invitationId, at)`, `insertAdminPermission(permission)`. Phase 1 already added `insertAdminPermission`; do not add it twice.
- `LIMITS` gains `perUserQueueLimitMin: 1`, `perUserQueueLimitMax: 50`, `inviteDays: 7`.

- [ ] **Step 1: Write the failing tests**

In `database.test.ts`:

```ts
it("stores organization caps and archives", () => {
  const org = repo.findOrganization("o1")!;
  expect(org.perUserQueueLimit).toBe(3);
  expect(org.archivedAt).toBeNull();
  repo.archiveOrganization("o1", "2026-12-04T00:00:00Z");
  expect(repo.findOrganization("o1")!.archivedAt).not.toBeNull();
  expect(repo.listOrganizationsByOwner("u1")).toEqual([]);
});

it("counts active entries per org across its queues", () => {
  expect(repo.countActiveEntriesInOrg("o1")).toBeGreaterThan(0);
  expect(repo.countActiveEntriesForUserInOrg("u3", "o1")).toBe(1);
  expect(repo.countActiveEntriesForUserInOrg("u3", "o2")).toBe(0);
});

it("deletes a queue and its service row", () => {
  const q = repo.findQueue("q5")!;
  repo.deleteQueue("q5");
  expect(repo.findQueue("q5")).toBeNull();
  expect(repo.listQueues().some((x) => x.serviceId === q.serviceId)).toBe(false);
});

it("stores, lists, and revokes an invitation", () => {
  const inv = { invitationId: "i1", token: "tok", queueId: "q1", createdBy: "u1",
    createdAt: "2026-12-04T00:00:00Z", expiresAt: "2026-12-11T00:00:00Z", revokedAt: null };
  repo.insertInvitation(inv);
  expect(repo.findInvitationByToken("tok")?.invitationId).toBe("i1");
  expect(repo.listInvitationsByQueue("q1").map((i) => i.invitationId)).toEqual(["i1"]);
  repo.revokeInvitation("i1", "2026-12-05T00:00:00Z");
  expect(repo.findInvitation("i1")!.revokedAt).not.toBeNull();
});
```

- [ ] **Step 2: Run and watch them fail**

Run: `npx vitest run app/lib/server/database.test.ts`
Expected: FAIL — unknown properties and functions.

- [ ] **Step 3: Implement schema, types, repo**

Organization gains `per_user_queue_limit INTEGER NOT NULL DEFAULT 3 CHECK (per_user_queue_limit BETWEEN 1 AND 50)` and `archived_at TEXT`. `invitation` is exactly the spec's SQL plus `CREATE INDEX ix_invitation_queue ON invitation(queue_id)`. `TABLES_IN_DROP_ORDER` gains `"invitation"` before `"queue"`. `toOrganization` maps the new columns. Queue delete runs `DELETE FROM queue` then `DELETE FROM service` in one transaction.

- [ ] **Step 4: Copy the schema and reset the database**

Update `docs/schema.sql` byte-for-byte, then delete `data/smartqueue.db*`.

- [ ] **Step 5: Run the suite**

Run: `npm test`. Expected: PASS, including parity.

- [ ] **Step 6: Commit**

```bash
git add app/lib/server docs/schema.sql
git commit -m "feat(orgs): add organization limits, archiving, and invitations to the schema"
```

---

### Task 2: Org access helper and organization service

**Files:**
- Modify: `app/lib/server/access.ts`
- Create: `app/lib/server/organizationService.ts`
- Test: `app/lib/server/organizationService.test.ts`

**Interfaces:**
- Produces: `requireOrgQueueAdmin(request, orgId, queueId): { user, queue, role }` — 404 when missing or mismatched, 403 for `USER`.
- Produces service: `createOrganization(userId, name)`, `listMyOrganizations(userId)`, `getOrganizationDetail(userId, orgId)`, `updateOrganizationSettings(userId, orgId, changes)`, `archiveOrganization(userId, orgId)`, `createQueue(userId, orgId, input)`, `updateQueue(userId, orgId, queueId, changes)`, `deleteQueue(userId, orgId, queueId)`.

- [ ] **Step 1: Write the failing tests**

```ts
it("refuses a queue that belongs to another org", () => {
  expect(() => getOrganizationDetail("u1", "o2")).toThrowError(/not found|permission/);
  expect(() => repo.findQueue("q1")!.orgId === "o2").toBe(false);
  const reqq = new Request("http://x", { headers: { authorization: `Bearer ${createSession("u1")}` } });
  expect(() => requireOrgQueueAdmin(reqq, "o2", "q1")).toThrowError(/not found/);
});

it("lets a queue admin read only their own queues", () => {
  const detail = getOrganizationDetail("u2", "o1");
  expect(detail.role).toBe("ADMIN");
  expect(detail.queues.every((q) => ["q1", "q2", "q4"].includes(q.queueId))).toBe(true);
});

it("creates a live org with default limits and the caller as owner", () => {
  const org = createOrganization("u3", "Sam's Fair");
  expect(org.ownerId).toBe("u3");
  expect(org.perUserQueueLimit).toBe(3);
  expect(org.archivedAt).toBeNull();
});

it("rejects a cap outside 1..50 and an empty name", () => {
  expect(() => updateOrganizationSettings("u1", "o1", { perUserQueueLimit: 0 })).toThrowError(/between/);
  expect(() => updateOrganizationSettings("u1", "o1", { perUserQueueLimit: 51 })).toThrowError(/between/);
  expect(() => createOrganization("u3", "  ")).toThrowError(/name/);
});

it("only the owner may archive or edit", () => {
  expect(() => archiveOrganization("u2", "o1")).toThrowError(/owner/);
  expect(() => updateOrganizationSettings("u2", "o1", { name: "x" })).toThrowError(/owner/);
});
```

- [ ] **Step 2: Run and watch them fail**

Run: `npx vitest run app/lib/server/organizationService.test.ts`

- [ ] **Step 3: Implement**

`requireOrgQueueAdmin` loads the queue, 404s when `!queue || queue.orgId !== orgId`, then uses `getQueueRole` and 403s on `USER`.

`createOrganization` trims the name, 400 `INVALID_FIELD` when empty or over `LIMITS.nameMax`, generates ids, defaults `totalCapacityLimit` to 100 and `perUserQueueLimit` to 3. `getOrganizationDetail` returns 404 for an archived org; `updateOrganizationSettings` and `archiveOrganization` read it with plain `repo.findOrganization`, so a live org stays editable while archived orgs drop out of lists only.

`getOrganizationDetail` resolves the caller with `requireOrgOwner` first and falls back to an admin check; owners get every queue, admins only their `adminQueueIds`, others 403. `archiveOrganization` writes `archivedAt`. `createQueue` builds the service and queue rows in one transaction with `LIMITS`-validated fields.

- [ ] **Step 4: Run the tests**

Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add app/lib/server/access.ts app/lib/server/organizationService.ts app/lib/server/organizationService.test.ts
git commit -m "feat(orgs): add org scoping and the organization service"
```

---

### Task 3: Organization routes

**Files:**
- Create: `app/api/organizations/route.ts`
- Create: `app/api/organizations/[orgId]/route.ts`
- Create: `app/api/organizations/[orgId]/queues/route.ts`
- Create: `app/api/organizations/[orgId]/queues/[queueId]/route.ts`
- Test: `app/lib/server/orgRoutes.test.ts`

**Interfaces:**
- Consumes: Task 2's service functions.
- Produces: `GET|POST /api/organizations`, `GET|PATCH|DELETE /api/organizations/[orgId]`, `POST /api/organizations/[orgId]/queues`, `PATCH|DELETE /api/organizations/[orgId]/queues/[queueId]`.

- [ ] **Step 1: Write the failing tests**

Cover: 201 on create, 401 signed out, 403 for a non-owner PATCH, 201 then 404-on-GET for an archived org, and 404 for a mismatched `orgId`/`queueId`.

- [ ] **Step 2: Run and watch them fail**

- [ ] **Step 3: Implement the handlers**

Thin wrappers: `requireUser` / `requireOrgOwner` / `requireOrgQueueAdmin`, `readJson`, `parseBody` with `name`/`perUserQueueLimit`/`totalCapacityLimit`/queue field rules from `LIMITS`, then the service call.

- [ ] **Step 4: Run the tests and commit**

```bash
git add app/api/organizations app/lib/server/orgRoutes.test.ts
git commit -m "feat(orgs): add organization and queue routes"
```

---

### Task 4: Organizations list and owner dashboard

**Files:**
- Create: `app/(app)/organizations/page.tsx`, `app/ui/organizations/organizations.module.css`
- Create: `app/(app)/organizations/[orgId]/owner-dashboard/page.tsx`, `app/ui/owner-dashboard/owner-dashboard.module.css`
- Create: `app/ui/organizations/create-org-dialog.tsx`
- Create: `app/ui/owner-dashboard/queue-form.tsx`, `app/ui/owner-dashboard/archive-dialog.tsx`
- Modify: `app/ui/Sidebar.tsx:26-47` (always-visible Organizations link)
- Test: `app/lib/server/sessionService.test.ts` (canManage already covered)

**Interfaces:**
- Consumes: Task 3's routes, `useSession()` for `canManage`, `refresh()`.
- Produces: `/organizations` and `/organizations/[orgId]/owner-dashboard`.

- [ ] **Step 1: Sidebar link**

Add to `SECONDARY_LINKS` a `/organizations` entry labelled "Organizations" with the grid icon. Render it always; add `sidebar__link--manage` (badge dot) only when `session.canManage`.

Also point `app/(app)/admin-dashboard/page.tsx` at `/organizations` now that the page exists. Phase 1 points it at `/user-dashboard` so phase 1 can merge alone; without this step the legacy sidebar link lands on the chooser's 404 in phase 2.

- [ ] **Step 2: Chooser page**

Server page: `const user = await ensureSession()`; fetch `listMyOrganizations` through the service directly (no round trip). Empty state with a `CreateOrgDialog`; owner rows link to the owner dashboard; admin rows list their queues as chips. Skeleton while the dialog submits.

- [ ] **Step 3: Owner dashboard**

Header (name, cap inputs, total capacity, queue count), queue create form, queue chips with an admin-dashboard link and a "View public page" link, per-queue invite controls (Task 6), and the archive action. Server page loads `getOrganizationDetail` and 404s for an admin who only administers queues (`notFound()`), pointing them at `/organizations`.

- [ ] **Step 4: Archive confirm**

Dialog naming the queue count; DELETE, then `refresh()` and `router.replace("/organizations")`.

- [ ] **Step 5: Verify**

320/768/1440 both themes: chooser, create dialog, owner dashboard, archive dialog. Keyboard: dialog focus trap and return. `sam@example.com` cannot open an org they do not manage.

- [ ] **Step 6: Commit**

```bash
git add -A app
git commit -m "feat(orgs): add the org chooser and owner dashboard"
```

---

### Task 5: Public queue page

**Files:**
- Create: `app/(app)/queues/[queueId]/page.tsx`, `app/ui/queue-detail/queue-detail.module.css`
- Test: `app/lib/server/queueUser.test.ts` (org archive behaviour)

**Interfaces:**
- Consumes: `GET /api/queues/[queueId]`, `joinQueue`/`leaveQueue` through the client helpers.
- Produces: `/queues/[queueId]`.

- [ ] **Step 1: Write the failing test**

```ts
it("hides queues of an archived org", () => {
  repo.archiveOrganization("o1", new Date().toISOString());
  expect(() => getQueueDetail("u3", "q1")).toThrowError(/not found/);
  expect(listQueues().some((q) => q.queueId === "q1")).toBe(false);
});
```

- [ ] **Step 2: Run it, then make `findActiveQueue` and `listQueues` filter archived orgs**

Join `organization` in `QUEUE_SELECT` and add `o.archived_at IS NULL` to both paths.

- [ ] **Step 3: Build the page**

Name, description, status badge, line length, wait, Join/Leave, cap message; disabled Join with "Booth limit reached" at the cap; archived notice.

- [ ] **Step 4: Verify and commit**

```bash
git add -A app
git commit -m "feat(orgs): add the public queue page"
```

---

### Task 6: Invitations

**Files:**
- Create: `app/lib/server/invitationService.ts`
- Create: `app/api/queues/[queueId]/invites/route.ts`
- Create: `app/api/invites/[token]/route.ts`, `app/api/invites/[token]/accept/route.ts`
- Create: `app/api/invitations/[invitationId]/route.ts`
- Create: `app/api/organizations/[orgId]/queues/[queueId]/admins/route.ts`
- Create: `app/api/organizations/[orgId]/queues/[queueId]/admins/[userId]/route.ts`
- Test: `app/lib/server/invitationService.test.ts`

**Interfaces:**
- Produces: `createInvite(userId, queueId)`, `previewInvite(token)`, `acceptInvite(userId, token)`, `revokeInvite(userId, invitationId)`, `listInvites(userId, queueId)`, `listAdmins(userId, orgId, queueId)`, `removeAdmin(userId, orgId, queueId, targetId)`.
- `acceptInvite` returns `{ orgId, queueId, already: boolean }`.

- [ ] **Step 1: Write the failing tests**

Cover: 7-day expiry from now; `previewInvite` reports `active|expired|revoked`; accept inserts an all-flags `admin_permission`; second accept is idempotent with `already: true`; owner accept adds no row; expired and revoked both 410 `INVITE_GONE`; revoke allowed for creator and owner, refused for an unrelated user; `removeAdmin` cuts access so `getQueueRole` drops to `USER`.

- [ ] **Step 2: Run and watch them fail**

- [ ] **Step 3: Implement the services and routes**

Token from `generateId()`; expiry `now + LIMITS.inviteDays`. `previewInvite` 404s on unknown tokens and returns `{ orgName, queueName, inviterName, state }`. Accept upserts all-ones flags via `insertAdminPermission`.

- [ ] **Step 4: Run, then build the invite page and controls**

`app/(invite)/layout.tsx` (StandaloneHeader, no redirect) and `app/(invite)/invite/[token]/page.tsx`, plus a copy-link button with a live "Link copied" region and a revoke list on the owner/queue dashboard.

- [ ] **Step 5: Verify**

Signed out → sign in through the page → accept lands on `/organizations` and the queue appears. Expired and revoked tokens show the named state.

- [ ] **Step 6: Commit**

```bash
git add -A app
git commit -m "feat(orgs): add queue-admin invitations"
```

---

### Task 7: Multi-queue caps and grouping

**Files:**
- Modify: `app/lib/server/queueUserService.ts:44-75`
- Modify: `app/lib/server/organizationService.ts` (join cap constants)
- Modify: `app/(app)/user-dashboard/page.tsx`, `app/(app)/queue-status/page.tsx`, `app/(app)/join-queue/page.tsx`
- Modify: `app/lib/apiMappers.ts` (org id/name on queue objects)
- Test: `app/lib/server/queueUser.test.ts`

**Interfaces:**
- Produces: `joinQueue` throws 409 `ORG_QUEUE_LIMIT` and 409 `ORG_CAPACITY` per the spec.

- [ ] **Step 1: Write the failing tests**

```ts
it("stops at the org's per-person cap", () => {
  repo.updateOrganization("o1", { perUserQueueLimit: 1 });
  expect(() => joinQueue("u10", "q1")).toThrowError(/booth/);
});

it("does not charge a slot for a deactivated queue", () => {
  repo.updateOrganization("o1", { perUserQueueLimit: 1 });
  repo.updateQueue("q5", { isActive: false });
  expect(joinQueue("u8", "q1").entry.status).toBe("WAITING");
});

it("stops at the org's total capacity", () => {
  repo.updateOrganization("o1", { totalCapacityLimit: repo.countActiveEntriesInOrg("o1") });
  expect(() => joinQueue("u10", "q1")).toThrowError(/capacity/);
});
```

- [ ] **Step 2: Run and watch them fail**

- [ ] **Step 3: Enforce in `joinQueue`**

After the `QUEUE_FULL` check: read the org's limits, count the user's active entries in that org's active queues, 409 `ORG_QUEUE_LIMIT` (`You can wait in ${limit} booths per event.`), then the total (`This event is at capacity.`).

- [ ] **Step 4: Group the UI**

Join queue groups by organization with a "2 of 3 booths" indicator; the dashboard shows one hero per active entry, most urgent first; queue status lists every entry and shows the `SERVING` code.

- [ ] **Step 5: Verify and commit**

```bash
git add -A app
git commit -m "feat(queue): allow several booths per event under a cap"
```

---

### Task 8: Phase gate

- [ ] `npx next typegen && npx tsc --noEmit && npm test && npm run lint && npm run build`.
- [ ] Screenshot sweep, both themes, 320/768/1440, all new routes.
- [ ] Report `git log --oneline -10`.