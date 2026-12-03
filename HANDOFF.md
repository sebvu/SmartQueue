# Handoff

## Progress

- Audited legacy `/api/userQueue`, `/api/serveUser`, and `/api/editQueue`
  callers. The only screen with them is `app/admin-dashboard/page.tsx`;
  read-only tests in `app/lib/server/*.test.ts` also exercise the old handlers.
- Migrated the dashboard's "Add TestUser" action from `POST /api/userQueue` to
  the session-backed `POST /api/queues/:queueId/join`. It sends no body (the
  server reads the session), waits for a successful response before updating the
  local list, and labels the row with the signed-in account name.
- No READ-ONLY, backend, schema, or `agent.sh` changes.

## Current state

- `npx tsc --noEmit` passes.
- `npx eslint app/admin-dashboard/page.tsx` reports only pre-existing warnings
  (unused `Queue`, unused `res`/`testQueues`/`deleteQueue`); no errors.
- Touched file: `app/admin-dashboard/page.tsx`.
- The remaining legacy calls still work, but the new admin endpoints do not
  exist yet, so the migration is marked `- [-]` rather than complete.

## Blockers and READ-ONLY notes

- `PATCH /api/queues/:queueId` (open/close, edit) and
  `POST /api/queues/:queueId/serve-next` have no route handlers yet. They are
  part of the `(backend, READ-ONLY)` item in section E, so
  `updateQueueStatus` and `serviceNextUser` still target `api/editQueue` and
  `api/serveUser` respectively.
- The dashboard still uses fake `q67${id}` ids, hard-coded org `o0`, and the
  legacy `../api/getQueues` list; those stay in section E.
- The local `QueueOld` list is mutated in place without a state update, so the
  manage view still needs the section E data-flow rewrite to re-render reliably.
- `app/lib/**` and `app/api/**` remain READ-ONLY.

## Exact next item

- [ ] Move the profile `fetch("api/me/profile")` out of the render body into an
  effect (or a hook) so it does not fire on every render.