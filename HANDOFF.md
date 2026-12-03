# Handoff

## Progress

- Replaced the local `User`, `QueueOld`, and `queueTest` declarations in
  `app/admin-dashboard/page.tsx` with shared server types:
  - `AdminQueue` extends the READ-ONLY `Queue` type with the screen's local
    waitlist fields (`users`, `currentUser`, `queueLength`);
  - `QueueUser` is a `Pick<PublicUser, "userId" | "name">`;
  - `createAdminQueue` builds the local placeholder with the existing defaults.
- Queue selection, list keys, and mutation payloads now use the server-style
  `queueId` string instead of the old numeric `id`.
- The former class methods are free handlers (`addUser`, `removeUser`,
  `updateQueueStatus`, `serviceNextUser`) that update React state, so the UI
  re-renders after add/remove/toggle. The {`"Add TestUser"`} label now shows the
  signed-in name, which matches the existing behavior of adding the caller.

## Current state

- `npx tsc --noEmit` passes.
- `npx eslint app/admin-dashboard/page.tsx` passes with two pre-existing
  warnings (`testQueues` and `deleteQueue` are unused).
- `git diff` inspected; only the admin page changed for this item.
- Touched files: `app/admin-dashboard/page.tsx`.
- No READ-ONLY files were edited and `agent.sh` was not touched.

## Blockers and READ-ONLY notes

- `app/lib/**` and `app/api/**` remain READ-ONLY. The admin page still uses
  the legacy `../api/getQueues`, `../api/addQueue`, `../api/editQueue`, and
  `../api/serveUser` endpoints until their replacement items.
- `GET /api/queues/:queueId/entries` does not exist yet; the local `users`
  array stays a client-side placeholder.
- Queue ids are still generated as `q67<n>`, and the org is hard-coded to `o0`,
  until the hard-coded-id item.

## Exact next item

- [ ] Load queues from `/api/queues` instead of legacy `../api/getQueues`, and
  map `queueId`/`queueLength`/`isOpen` correctly.
  File: `app/admin-dashboard/page.tsx`. `/api/queues` returns `QueueListItem`
  (`Queue` plus `queueLength`/`estimatedWaitMinutes`/`isFull`), so map each
  response item into `AdminQueue` and replace the `testQueues` placeholder.