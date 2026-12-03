# Handoff

## Progress

- Worked the next unchecked item (section F, confirm the seeded demo/admin
  accounts can manage their seeded orgs/queues) and marked it `- [x]`.
- Audited `app/lib/server/mockData.ts` against `app/lib/server/access.ts`:
  - `u1` / `owner@example.com` owns `o1` (queues q1–q5).
  - `u2` / `admin@example.com` has admin rows for q1, q2, and q4.
  - `u6` / `priya@example.com` owns `o2`; `u7` / `marcus@example.com` has admin
    rows for q6 and q7.
  - Every seeded account with `role === "ADMIN"` resolves to `OWNER` or `ADMIN`
    on at least one seeded queue; `u3` stays `USER` on q1.
- Ran `npx vitest run app/lib/server/foundation.test.ts
  app/lib/server/database.test.ts` (47 passed), then a temporary audit test over
  every seeded `ADMIN` account (2 passed). The temp test was removed, so no
  READ-ONLY file changed.

## Current state

- `git status` was clean before the item.
- No application code changed; only `PROGRESS-LOGIC.md` and this handoff.
- `npx tsc --noEmit` passes.
- `git diff --check` passes.
- No READ-ONLY files were edited and `agent.sh` was not touched.
- The section E backend items remain blocked: admin create/edit/serve/remove
  still need the missing route handlers before they work end to end.

## Blockers and READ-ONLY notes

- The seed data grants the intended permissions, but the admin dashboard still
  uses the account-level `ADMIN` role as its gate and loads every active queue
  from `/api/queues`, not only queues the account owns or administers. This is
  the next item and is fixable in UI code.
- The missing admin endpoints (`POST /api/queues`, `PATCH
  /api/queues/:queueId`, entries, serve-next, delete entry) are still READ-ONLY
  backend work tracked in section E.

## Exact next item

- [ ] Distinguish account `role === "ADMIN"` from per-queue `OWNER`/`ADMIN`
  access; the Sidebar and guard should not grant queue powers from the account
  role alone.
