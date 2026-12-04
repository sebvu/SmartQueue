# Phase 5–6 — Turn confirmation and sweep: Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** When someone is called, their screen shows a six-digit code; the booth admin enters it to complete the visit, or overrides.

**Architecture:** Calling promotes the next waiting entry, generates a code on it, and notifies. Verification writes `VERIFIED` then `COMPLETED` in one transaction and clears the code. Everything is scoped through `requireOrgQueueAdmin`.

**Tech Stack:** Next.js 16 App Router, SQLite/`better-sqlite3`, `crypto.randomInt`, Vitest.

**Spec:** `/home/Jester/.plannotator/plans/session-guard-organizations-an-2026-12-04-approved.md` — sections "Queue administration", "Accessibility", "Failure and empty states".

**Depends on:** phase 2–4 (org routes, queue admin dashboard, public queue page).

## Global Constraints

- Codes: six digits, `crypto.randomInt(0, 1_000_000)` padded, unique among the queue's `SERVING` entries, ten attempts then 409 `CODE_UNAVAILABLE`.
- `confirmation_code TEXT` and `confirmation_code_at TEXT`, nullable, with the six-digit `GLOB` check.
- `VERIFIED` is transient: written and superseded by `COMPLETED` in the same transaction.
- Wrong code is 409 `CODE_INCORRECT` and does not complete.
- Code display is `aria-live="polite"`, tabular numerals, visually grouped `123 456` while the value stays six digits.
- Code input: `inputMode="numeric"`, `autoComplete="one-time-code"`, `maxLength=6`, real label.
- SQL only in `repo.ts`. Verification per task: typegen → typecheck → targeted test → lint → screenshots.
- Commit after each task.

## Review Focus

- Two admins opening the same queue: a second `call` must not leave two `SERVING` entries.
- A person refreshed on the status screen: the code must still be there, and must be gone after completion.
- A wrong code typed twice: first attempt 409 with the field still focused and its text selected; the correct code then succeeds.
- A code with leading zeros (`000123`): displays and compares as six digits.
- Completed or removed entries: disappear from the admin list, keep their history row, and free the org slot.

---

### Task 1: Entry code columns and code generation

**Files:**
- Modify: `app/lib/server/schema.ts:78-90` (queue_entry)
- Modify: `docs/schema.sql`
- Modify: `app/lib/server/types.ts` (`QueueEntry`)
- Modify: `app/lib/server/repo.ts` (`ENTRY_SELECT`, `toEntry`, `insertEntry`, `setConfirmationCode`, `clearConfirmationCode`, `findServingEntry`)
- Test: `app/lib/server/verificationService.test.ts`

**Interfaces:**
- Produces: `QueueEntry.confirmationCode: string | null` and `.confirmationCodeAt: string | null`.
- Produces: `repo.setConfirmationCode(entryId, code, at)`, `repo.clearConfirmationCode(entryId)`, `repo.findServingEntry(queueId)`.
- Produces: `generateCode(queueId): string` in `verificationService.ts`.

- [ ] **Step 1: Write the failing test**

```ts
it("generates six digits unique among the serving entries", () => {
  const code = generateCode("q1");
  expect(code).toMatch(/^\d{6}$/);
  const other = generateCode("q1");
  expect(other).not.toBe(code);
});

it("pads a low random draw to six digits", () => {
  vi.spyOn(crypto, "randomInt").mockReturnValue(123);
  expect(generateCode("q2")).toBe("000123");
});

it("gives up after ten collisions", () => {
  repo.setConfirmationCode("e-existing", "123456", new Date().toISOString());
  vi.spyOn(crypto, "randomInt").mockReturnValue(123456);
  expect(() => generateCode("q1")).toThrowError(/code/i);
});
```

- [ ] **Step 2: Run and watch it fail**

Run: `npx vitest run app/lib/server/verificationService.test.ts`

- [ ] **Step 3: Implement**

Schema columns plus `CHECK (confirmation_code IS NULL OR confirmation_code GLOB '[0-9][0-9][0-9][0-9][0-9][0-9]')`; map in `toEntry`; accept in `insertEntry`. `generateCode` loops ten times, rejecting a value already held by a `SERVING` entry in that queue, then throws `ApiError(409, "CODE_UNAVAILABLE", "Could not generate a code. Try again.")`.

- [ ] **Step 4: Copy schema, reset the database, run tests, commit**

```bash
git add app/lib/server docs/schema.sql
git commit -m "feat(queue): store turn confirmation codes"
```

---

### Task 2: Call, verify, override, and remove

**Files:**
- Create: `app/lib/server/verificationService.ts`
- Create: `app/api/organizations/[orgId]/queues/[queueId]/entries/route.ts`
- Create: `app/api/organizations/[orgId]/queues/[queueId]/call/route.ts`
- Create: `app/api/organizations/[orgId]/queues/[queueId]/verify/route.ts`
- Create: `app/api/organizations/[orgId]/queues/[queueId]/complete/route.ts`
- Create: `app/api/organizations/[orgId]/queues/[queueId]/entries/[entryId]/remove/route.ts`
- Test: `app/lib/server/verificationService.test.ts`

**Interfaces:**
- Produces: `callNext(orgId, queueId)`, `verifyEntry(orgId, queueId, entryId, code)`, `completeEntry(orgId, queueId, entryId)`, `removeEntry(orgId, queueId, entryId)`, `listEntryRows(orgId, queueId)`.

- [ ] **Step 1: Write the failing tests**

Imports: `callNext`, `verifyEntry`, `completeEntry`, `removeEntry` from `verificationService`; `ACTIVE_STATUSES` from `queueLogic`; `repo`; `resetStore` in `beforeEach`.

```ts
it("calls the next person, completing the current one and setting a code", () => {
  repo.setEntryStatus("e-q1-u4", "SERVING"); // u4 is first in q1's order
  const { completed, serving } = callNext("o1", "q1");
  expect(completed?.status).toBe("COMPLETED");
  expect(serving?.status).toBe("SERVING");
  expect(serving?.confirmationCode).toMatch(/^\d{6}$/);
});

it("verifies with the right code and clears it", () => {
  const { serving } = callNext("o1", "q2");
  const done = verifyEntry("o1", "q2", serving!.entryId, serving!.confirmationCode!);
  expect(done.status).toBe("COMPLETED");
  expect(done.confirmationCode).toBeNull();
  expect(done.endedAt).not.toBeNull();
});

it("rejects a wrong code without completing", () => {
  const { serving } = callNext("o1", "q2");
  const wrong = serving!.confirmationCode === "000000" ? "111111" : "000000";
  expect(() => verifyEntry("o1", "q2", serving!.entryId, wrong)).toThrowError(/code/i);
  expect(repo.findEntry(serving!.entryId)!.status).toBe("SERVING");
});

it("overrides without a code", () => {
  const { serving } = callNext("o1", "q2");
  expect(completeEntry("o1", "q2", serving!.entryId).status).toBe("COMPLETED");
});

it("refuses a closed queue and an empty line", () => {
  repo.updateQueue("q2", { isOpen: false });
  expect(() => callNext("o1", "q2")).toThrowError(/closed/);
});

it("removes an entry and frees the org slot", () => {
  const before = repo.countActiveEntriesInOrg("o1");
  removeEntry("o1", "q1", repo.findActiveEntry("u3", "q1", ACTIVE_STATUSES)!.entryId);
  expect(repo.countActiveEntriesInOrg("o1")).toBe(before - 1);
});
```

- [ ] **Step 2: Run and watch them fail**

- [ ] **Step 3: Implement**

`callNext` runs one transaction: 409 `QUEUE_CLOSED` when closed; complete any `SERVING`; take the first `WAITING`; set `SERVING`; set the code; notify `Your turn at ${queue.name}. Show this code: ${code}`. `verifyEntry` compares with a normalised six-digit string, 404 unknown entry, 409 `CODE_INCORRECT`, then `VERIFIED` + `COMPLETED` + clear in one transaction and notify. `completeEntry` does the same without comparison. `removeEntry` writes `REMOVED` and notifies. Each returns the entry; the routes wrap with `requireOrgQueueAdmin`.

- [ ] **Step 4: Run the tests**

Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add app/api/organizations app/lib/server/verificationService.ts app/lib/server/verificationService.test.ts
git commit -m "feat(queue): call, verify, override, and remove entries"
```

---

### Task 3: Queue admin dashboard

**Files:**
- Create: `app/(app)/organizations/[orgId]/[queueId]/admin-dashboard/page.tsx`
- Create: `app/ui/queue-admin/queue-admin.module.css`
- Create: `app/ui/queue-admin/entry-row.tsx`, `app/ui/queue-admin/code-field.tsx`
- Test: manual (route logic covered in Task 2)

**Interfaces:**
- Consumes: Task 2's endpoints, `requireOrgQueueAdmin`, existing priority-bar and serving-glow styles from `admin-dashboard.module.css`.

- [ ] **Step 1: Server page**

`await ensureSession()`; `requireOrgQueueAdmin`; `listEntryRows`; render the header (queue name, org name, state, line length, wait), the invite control, the admins list, the call button, and rows.

- [ ] **Step 2: Rows**

Position, name, joined time, status badge, and for `SERVING` a `CodeField` (label "Confirmation code", numeric, `one-time-code`) with Verify, Complete (override), and Remove. Reuse the priority bar and glow classes.

- [ ] **Step 3: Admins and invites**

A short panel above the rows: the invite copy button with the revoke list, the current admins with a Remove action (owner or peer admin), refreshing after each change.

- [ ] **Step 3: Empty and closed states**

No entries: "Nobody is waiting." Closed: a state badge and a disabled Call with the reason. Shift the later step numbers' content under the right headings if needed.

- [ ] **Step 4: Verify**

Two browser windows as owner and queue admin on the same queue; call in one, the other's list updates on focus. Wrong code keeps focus and selects the text. 320/768/1440 both themes.

- [ ] **Step 5: Commit**

```bash
git add -A app
git commit -m "feat(queue): add the queue admin dashboard"
```

---

### Task 4: Show the code to the person waiting

**Files:**
- Modify: `app/(app)/queue-status/page.tsx`
- Modify: `app/ui/queue-status/queue-status.module.css`
- Modify: `app/lib/apiMappers.ts` (`toCurrentEntry` carries the code)

**Interfaces:**
- Consumes: `session.activeEntries` (the code arrives in the snapshot and in `/api/me/entries`).

- [ ] **Step 1: Add the field**

`ApiMyEntry` and `MyEntry` gain `confirmationCode: string | null`; the mapper passes it through.

- [ ] **Step 2: Render it**

On a `SERVING` card only: label "Your confirmation code", the value grouped `123 456` with `aria-hidden` separators while the accessible name stays six digits, `tabular-nums`, `aria-live="polite"`.

- [ ] **Step 3: Copy button**

A 44px "Copy code" button writing the six digits, announcing "Code copied" in a live region.

- [ ] **Step 4: Verify**

Refresh keeps the code; completing clears it and the card moves to history. Screenshot 320 and 1440, both themes.

- [ ] **Step 5: Commit**

```bash
git add -A app
git commit -m "feat(queue): show the confirmation code on the status card"
```

---

### Task 5: Sweep

**Files:**
- Modify: `docs/API.md`, `docs/DATABASE.md`, `AGENTS.md`
- Modify: `app/lib/server/mockData.ts` + `db.ts` (invitation seeds, org caps)
- Test: `app/lib/server/database.test.ts`

- [ ] **Step 1: Seed**

Give `o1`/`o2` explicit `perUserQueueLimit: 3`; seed one active invite per seeded queue, one expired, one revoked, with valid `created_by`. Leave confirmation columns null.

- [ ] **Step 2: Docs**

`docs/API.md`: the new endpoints, error codes (`ORG_QUEUE_LIMIT`, `ORG_CAPACITY`, `CODE_INCORRECT`, `CODE_UNAVAILABLE`, `INVITE_GONE`), and that `/api/auth/session` exists. `docs/DATABASE.md`: new columns and table. `AGENTS.md`: route groups, `pageAuth`, the org model, and that `role` is legacy.

- [ ] **Step 3: Full verification**

`npx next typegen && npx tsc --noEmit && npm test && npm run lint && npm run build`; confirm 5 errors / 10 warnings and only the known `/profile` build log.

- [ ] **Step 4: Final sweep**

Every route, both themes, 320/768/1440; overflow clean; keyboard-only pass including dialogs, the code field, and copy; reduced motion.

- [ ] **Step 5: Commit and report**

```bash
git add -A
git commit -m "docs: document organizations, invitations, and confirmation"
git log --oneline -12
```