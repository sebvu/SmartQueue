# Handoff

## Progress

- Completed section G: "Make `apiGet`/`apiSend` callers handle real failures."
- The notification read/read-all mutations in `app/ui/NotificationProvider.tsx`
  now use `apiRequest` instead of the boolean-only `apiSend`, so they can read
  the real status and server message.
- Added a single in-flight mutation guard, pending state, `aria-busy`, disabled
  controls, and "Saving..."/"Marking..." labels.
- Failures now use `apiErrorMessage` (server message first, then `404`/`409`
  hints) and render a retry/dismiss alert on `/notifications`.
- Background notification polling pauses while a mutation is in flight, and a
  successful refresh clears the mutation error.
- The only remaining `apiGet`/`apiSend` caller is the unused legacy
  `app/lib/NotificationContext.tsx` (READ-ONLY); every mounted screen imports
  the migrated `app/ui/NotificationProvider.tsx`.

## Current state

- `git status` was clean before the item.
- `npx tsc --noEmit` passes.
- `npx eslint` passes on both touched TSX files.
- Changed: `app/ui/NotificationProvider.tsx`, `app/notifications/page.tsx`,
  `app/ui/notifications/notifications.module.css`, `PROGRESS-LOGIC.md`, and
  this handoff.
- No READ-ONLY files were edited and `agent.sh` was not touched.
- No browser smoke test was run in this pass; the signed-in mutation and
  signed-out paths were verified by code trace.

## Blockers and READ-ONLY notes

- `app/lib/api.ts` remains READ-ONLY; `apiGet`/`apiSend` still exist, but no
  active component calls them. The legacy READ-ONLY `NotificationContext.tsx`
  still uses them and is not mounted.
- Read mutations still keep the optimistic read state after a failure; the
  error banner offers a retry, but local state is not rolled back yet. That is
  the next item.
- Admin create/edit/deactivate/serve/remove still receive `404`/`405` until the
  READ-ONLY backend item (section E) adds the missing route handlers.
- The per-queue `ownedOrgIds`/`adminQueueIds` signal is still unavailable, so
  the dashboard continues to treat every loaded active queue as manageable.

## Exact next item

- [ ] Add error rollback to notification read/read-all mutations; they update
  optimistically and ignore the response today.
