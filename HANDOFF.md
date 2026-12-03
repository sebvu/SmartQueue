# Handoff

## Progress

- Completed the admin queue-load item. `app/admin-dashboard/page.tsx` now loads
  the queue list from `GET /api/queues` via `apiRequest` instead of the legacy
  `../api/getQueues`.
- Added `toAdminQueue`, which maps each server `QueueListItem` into the screen's
  `AdminQueue` shape: server `queueId`, live `queueLength`, real `isOpen`, and
  the remaining `Queue` fields. The mapping explicitly defaults the local
  waitlist placeholders (`users: []`, `currentUser: null`).
- The fetch is cancellation-guarded so a response arriving after sign-out or
  unmount cannot set state. The unused `testQueues` state and its `Queue[]`
  fetch result were removed.

## Current state

- `npx tsc --noEmit` passes.
- `npx eslint app/admin-dashboard/page.tsx` passes with one pre-existing
  warning (`deleteQueue` is still unused until its wiring item).
- `git diff` inspected; only `app/admin-dashboard/page.tsx` changed.
- No READ-ONLY files were edited and `agent.sh` was not touched.
- `GET /api/queues` is the general queue browser and returns every active queue,
  not only queues the signed-in admin can manage. Admin-specific filtering still
  depends on the `/api/auth/me` expansion item.

## Blockers and READ-ONLY notes

- `app/lib/**` and `app/api/**` remain READ-ONLY.
- `GET /api/queues/:queueId/entries` does not exist yet, so the manage panel's
  `users` list and current-serving person remain empty placeholders.
- Queue creation still posts to legacy `../api/addQueue` and generates `q67<n>`
  ids with org `o0` until the create/hard-coded-id items.

## Exact next item

- [ ] Remove hard-coded ids: queue ids must come from the server (not `q67${id}`),
  the org from the owner's organization (not `o0`), and test users from real
  account ids (not `u67`).
  File: `app/admin-dashboard/page.tsx`. The list now carries server queue ids
  and org ids; `createAdminQueue` still fabricates them with `currQueueId`, and
  `serviceNextUser` still sends `userId: "u67"`.