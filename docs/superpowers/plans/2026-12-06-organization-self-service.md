# Organization Self-Service Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Let every signed-in person create an organization, create queues in it, and report on those queues individually or as an organization aggregate.

**Architecture:** Organization creation is a new authenticated route backed by a small service and one repo insert. Admin and Reports become universally reachable; Admin gains an owned-organization block, and reports gain an `orgId` scope derived from the caller's existing reportable set. No schema change.

**Tech Stack:** Next.js 16 App Router, React 19, TypeScript, Vitest, SQLite/libSQL.

**Spec:** `docs/superpowers/specs/2026-12-06-organization-self-service-design.md`

## Global Constraints

- `npm test` covers all tests; a focused run is `npx vitest run <path>`.
- Typecheck is `npx next typegen && npx tsc --noEmit`.
- Lint baseline is three pre-existing errors and two warnings; no new ones.
- Always `await` repo/service calls.
- SQL belongs in `app/lib/server/repo.ts`; routes use `handle`, `readJson`, `parseBody`, `requireUser`, `ok`/`created`.
- Test setup uses `await resetStore()` in an async `beforeEach` and `:memory:`.
- Limits come from `LIMITS` (`LIMITS.nameMax` is 100). Do not hardcode 100 in the service.
- Old routes return raw JSON; new routes use the `{ data }` envelope.
- No schema or `docs/schema.sql` change.
- Do not remove the sample-data fallback on UI screens.

## Review Focus

- A whitespace-only or 101-character organization name must get a field-level 400, not a blank organization.
- An organization owner with zero queues must get a successful empty report, not a 403.
- A caller must never get rows from an organization or queue they do not own or administer.
- Passing `orgId` plus a queue from another organization must be refused, not silently ignored.
- Switching the report organization must clear a queue choice that no longer belongs to it, rather than leave stale options.

---

### Task 1: Repository primitives and organization service

**Files:**
- Modify: `app/lib/server/repo.ts` (beside `findOrganization`, around line 147)
- Create: `app/lib/server/organizationService.ts`
- Test: `app/lib/server/organizationService.test.ts`

**Interfaces:**
- Consumes: `generateId()` from `./store`, `LIMITS.nameMax` from `./config`, `ApiError` from `./http`.
- Produces: `repo.insertOrganization(org: Organization): Promise<void>`; `createOrganization(userId: string, name: unknown): Promise<Organization>`.

- [ ] **Step 1: Write the failing tests**

Create tests covering:
- `createOrganization("u3", "  Sam's Fair  ")` returns `name === "Sam's Fair"`, `ownerId === "u3"`, `totalCapacityLimit === 100`, and a generated `orgId`; the row is readable with `repo.findOrganization`.
- A second call for `u3` succeeds with a different `orgId`.
- `"   "` throws an `ApiError` with status 400 and a `fields.name` message.
- `"x".repeat(LIMITS.nameMax + 1)` does the same.
- After creating one organization, `buildSession("u3")` has `canManage === true` and one `OWNER` organization with that name.

- [ ] **Step 2: Run the test and watch it fail**

Run: `npx vitest run app/lib/server/organizationService.test.ts`
Expected: FAIL because `organizationService.ts` and `repo.insertOrganization` do not exist.

- [ ] **Step 3: Add `insertOrganization`**

One prepared insert of `org_id, owner_id, name, total_capacity_limit, created_at` in `repo.ts`.

- [ ] **Step 4: Implement `createOrganization`**

Trim the input; when it is not a string or trims empty or exceeds `LIMITS.nameMax`, throw `new ApiError(400, "VALIDATION_ERROR", "Some fields are invalid.", { name: ... })`. Otherwise insert `{ orgId: generateId(), ownerId: userId, name, totalCapacityLimit: 100, createdAt: new Date().toISOString() }` and return it.

- [ ] **Step 5: Run the test and watch it pass**

Run: `npx vitest run app/lib/server/organizationService.test.ts`
Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add app/lib/server/repo.ts app/lib/server/organizationService.ts app/lib/server/organizationService.test.ts
git commit -m "feat(orgs): add organization creation service"
```

---

### Task 2: Organization route

**Files:**
- Create: `app/api/organizations/route.ts`
- Test: `app/lib/server/organizationRoutes.test.ts`

**Interfaces:**
- Consumes: `createOrganization` from Task 1.
- Produces: `POST /api/organizations`, body `{ name }`, responding 201 `{ data: Organization }`; 401 signed out; 400 with field errors.

- [ ] **Step 1: Write the failing tests**

Using a Bearer session request helper like `app/lib/server/reports.test.ts`, cover:
- signed out → 401;
- body `{ name: "   " }` → 400 and `error.fields.name`;
- body `{ name: "Campus Robotics" }` → 201, `data.ownerId === "u3"`, and `buildSession("u3").organizations` contains an `OWNER` entry with that name.

- [ ] **Step 2: Run and watch it fail**

Run: `npx vitest run app/lib/server/organizationRoutes.test.ts`
Expected: FAIL because the route does not exist.

- [ ] **Step 3: Implement the route**

`POST = handle(async (request) => { const user = await requireUser(request); const body = parseBody(await readJson(request), { name: { type: "string", maxLength: LIMITS.nameMax } }); return created(await createOrganization(user.userId, body.name)); })`.

- [ ] **Step 4: Run and watch it pass**

Run: `npx vitest run app/lib/server/organizationRoutes.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add app/api/organizations/route.ts app/lib/server/organizationRoutes.test.ts
git commit -m "feat(orgs): add organization creation route"
```

---

### Task 3: Admin organization block and universal links

**Files:**
- Modify: `app/ui/Sidebar.tsx:67-70,76,108-109`
- Modify: `app/(app)/admin-dashboard/page-client.tsx:51-58,556-570,596-612`
- Modify: `app/ui/admin-dashboard/admin-dashboard.module.css`

**Interfaces:**
- Consumes: `POST /api/organizations` from Task 2, `useSession().refresh` and `session.organizations` (each `{ orgId, name, role }`).
- Produces: visible Admin/Reports links for every signed-in person; an owned-organization block whose created org is selected for queue creation.

- [ ] **Step 1: Make both links unconditional**

In `Sidebar.tsx`, render `ADMIN_LINK` and `REPORTS_LINK` without `session.canManage`; remove the now-unused `useSession` import/read and update the comment above `ADMIN_LINK`.

- [ ] **Step 2: Add organization state and create handler**

In `page-client.tsx`, destructure `refresh` from `useSession()`. Add `creatingOrg`, `orgName`, and a `createOrganization` handler that posts `{ name: orgName }` through `apiRequest<Organization>`. On success: `await refresh()`, `setOrgId(org.orgId)`, clear the name, close the form. On failure: `setError(result.message ?? "Failed to create organization.")` and keep the form open.

- [ ] **Step 3: Render "Your organizations" above the queue action**

- Heading "Your organizations".
- Owned organization names as a list.
- With none: "Create an organization to start a queue. You will be its owner and can invite queue admins."
- `+ New organization` button opening a one-field form (`maxLength={LIMITS.nameMax}` client-side equivalent 100, required) with Create/Cancel.
- Keep `+ Create queue` for people with at least one owned org.

- [ ] **Step 4: Fix empty-state copy**

Panel empty state becomes "No queues yet. Create one to manage it here." The visual style follows existing section/button tokens.

- [ ] **Step 5: Verify**

Run: `npx next typegen && npx tsc --noEmit`
Run: `npm run lint`
Expected: typecheck clean; lint at the three errors/two warnings baseline.

- [ ] **Step 6: Commit**

```bash
git add app/ui/Sidebar.tsx 'app/(app)/admin-dashboard/page-client.tsx' app/ui/admin-dashboard/admin-dashboard.module.css
git commit -m "feat(orgs): let anyone create an organization from admin"
```

---

### Task 4: Report organization scope and empty reports

**Files:**
- Modify: `app/lib/server/reportService.ts`
- Modify: `app/api/admin/reports/route.ts`
- Test: `app/lib/server/reports.test.ts`

**Interfaces:**
- Consumes: `repo.listOrganizationsByIds`, `getAdminQueueIds`, `reportableQueues`.
- Produces: `ReportParams.orgId?: string | null`; `Report.organizations: { orgId; name }[]`; `Report.queues` entries gain `orgId`; allowed-organization filtering in `generateReport`.

- [ ] **Step 1: Write the failing tests**

Change "refuses normal users (403)" to expect 200 and an empty summary with zero rows for `u3`. Add:
- owner `u1` with `{ orgId: "o1" }` sees all five o1 queues' rows, while `organizations` for `u2` contains only `o1`;
- admin `u2` with `{ orgId: "o1" }` gets only q1/q2/q4's activity;
- `u2` requesting `orgId: "o2"` → 403, and `queueId: "q6", orgId: "o1"` → 403;
- CSV for `?orgId=o1&type=queues&format=csv` includes General Advising and excludes Equipment Checkout;
- owner with zero queues still returns a ready empty report. Create `orgId` via `createOrganization` if no seed fixture fits.

- [ ] **Step 2: Run and watch it fail**

Run: `npx vitest run app/lib/server/reports.test.ts`
Expected: FAIL on the changed 403 expectation and missing `organizations`/`orgId`.

- [ ] **Step 3: Implement allowed organizations**

Add `reportableOrganizations(user)`: owned orgs plus orgs of administered queues, deduped by `orgId`, using `repo.listOrganizationsByIds`. Remove the zero-queue 403. Resolve `orgId`, validate membership (foreign → 403; missing → 404). When both `orgId` and `queueId` are given, 403 unless the queue is in that org. Filter `allowed` by `orgId` before deriving `queueIds`. Return `organizations` filtered to allowed orgs, and include `orgId` on each entry in `queues`.

- [ ] **Step 4: Thread `orgId` through the route**

Read `params.get("orgId")` and pass it to `generateReport`; add `orgId` to the documented query in the route comment.

- [ ] **Step 5: Run and watch it pass**

Run: `npx vitest run app/lib/server/reports.test.ts`
Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add app/lib/server/reportService.ts app/api/admin/reports/route.ts app/lib/server/reports.test.ts
git commit -m "feat(reports): scope reports by organization and allow empty reports"
```

---

### Task 5: Reports organization filter and empty state

**Files:**
- Modify: `app/(app)/reports/page-client.tsx`
- Modify: `app/ui/reports/reports.module.css`

**Interfaces:**
- Consumes: Task 4's `orgId` parameter, `Report.organizations`, and `Report.queues[].orgId`.
- Produces: an organization select, queue choices narrowed to it, empty state linking to Admin.

- [ ] **Step 1: Extend the report data type**

Add `orgId` to queue entries and `organizations: { orgId: string; name: string }[]` to `ReportData`.

- [ ] **Step 2: Add organization state and query parameter**

Add `orgId`. Put it in `query` before `queueId`. On org change, clear `queueId`. "Clear filters" clears it too.

- [ ] **Step 3: Render the controls**

Add an Organization select above Queue: "All my organizations" plus `report.organizations`. Filter queue options to `q.orgId === orgId` when an organization is selected. Disable both selects with no options. Update the subtitle to mention one queue or a whole organization.

- [ ] **Step 4: Empty state**

When ready and both `report.queues` and `report.organizations` are empty, show "You do not manage any queues yet. Create an organization and a queue to start reporting." with a link to `/admin-dashboard`. Otherwise keep the existing no-data message.

- [ ] **Step 5: Verify**

Run: `npx next typegen && npx tsc --noEmit`
Run: `npm run lint`
Expected: typecheck clean; lint baseline.

- [ ] **Step 6: Commit**

```bash
git add 'app/(app)/reports/page-client.tsx' app/ui/reports/reports.module.css
git commit -m "feat(reports): add organization filter and empty state"
```

---

### Task 6: Documentation and end-to-end smoke

**Files:**
- Modify: `docs/API.md`
- Modify: `docs/ASSISTANT.md:reports section` if it names report permissions
- Modify: `README.md` if the getting-started flow names queue creation

**Interfaces:**
- Consumes: everything above.
- Produces: documented routes and a verified owner/admin flow.

- [ ] **Step 1: Document**

In `docs/API.md`, add `POST /api/organizations` (`{ name }`, 201) and `orgId` to the reports query. State that any signed-in account may create an organization and that only its owner may create queues in it.

- [ ] **Step 2: Full gates**

Run: `npx next typegen && npx tsc --noEmit && npm test && npm run lint && npm run build`
Expected: typecheck/tests/build pass; lint baseline only.

- [ ] **Step 3: Browser smoke**

Start `next dev -p 3101` with the local DB. As `sam@example.com`:
1. Confirm Admin and Reports are in the sidebar.
2. Create an organization; confirm it is selected and the empty state disappears.
3. Create a queue; confirm it appears in Admin and on Join queue.
4. Open Reports; select the organization and confirm its queue appears; select the queue and download CSV.
5. Add `marcus@example.com` as a queue admin from Manage queue.
6. Sign in as `marcus@example.com`; confirm Admin shows the one queue, not Sam's other queues, and Reports shows only that queue.
7. At 390px width confirm the new organization block and report select do not overflow.

- [ ] **Step 4: Commit**

```bash
git add docs/API.md docs/ASSISTANT.md README.md
git commit -m "docs: document organization self-service and report scoping"
```

---

## Self-review

- Spec organization creation → Tasks 1–3.
- Admin invitation unchanged → Task 6 smoke step 5–6.
- Reports always reachable, aggregate/queue/empty → Tasks 4–5.
- No schema → Global Constraints.
- Docs → Task 6.
- Failure modes in Review Focus → tests in Tasks 1, 4 and smoke steps 3–4.