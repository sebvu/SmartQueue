# Handoff

## Progress

- Completed section G: "Add integration checks with the seeded demo accounts."
- Added `app/lib/server/demoAccounts.integration.test.ts` with 7 route-level
  tests covering:
  - signed-out `401`s and the `AppShell` public-route/redirect wiring
  - login with a seeded account, logout cookie destruction, and bad-password `401`
  - join, `almostReady`, duplicate-join `409`, and leave
  - serve, served history, and the "It's your turn!" notification
  - single-notification read and mark-all-read
  - admin create/edit/serve, plus remove/deactivate through the repo calls the
    future handlers will use
- `npx vitest run` passes (10 files, 107 tests), `npx tsc --noEmit` passes, and
  eslint is clean on the new test file.

## Current state

- `git status` was clean before the item.
- Changed: the new test file, `PROGRESS-LOGIC.md`, and this handoff.
- No READ-ONLY files were edited and `agent.sh` was not touched.
- The signed-out redirect is verified at the guard-source/API level because no
  DOM test library is installed.

## Blockers and READ-ONLY notes

- Admin create/edit/serve are exercised through the legacy routes, and
  remove/deactivate through the underlying repo calls, because the new
  `/api/queues` admin handlers are still blocked in section E (READ-ONLY).
- `riley@example.com`/`u10` has no password hash, so the tests use Casey (`u5`)
  as the second seeded queue user.

## Exact next item

- [ ] Run `npx vitest run` and confirm the READ-ONLY service tests still pass
  after backend work.