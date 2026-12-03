# Handoff

## Progress

- Completed section G: "Add error rollback to notification read/read-all
  mutations."
- `NotificationProvider.runMutation` now snapshots the read flag of every
  notification before applying the optimistic update.
- When the `PATCH`/`POST` fails, it restores only the flags that mutation
  changed. Notifications that arrive while the request is in flight keep their
  own state instead of being overwritten.
- The mutation error copy now says the list was restored, and the existing
  retry path still re-runs the failed mutation.
- Rollback happens before the error banner is shown, so the list, unread count,
  and bell badge are consistent with the failure.

## Current state

- `git status` was clean before the item.
- `npx tsc --noEmit` passes.
- `npx eslint app/ui/NotificationProvider.tsx` passes.
- Changed: `app/ui/NotificationProvider.tsx`, `PROGRESS-LOGIC.md`, and this
  handoff.
- No READ-ONLY files were edited and `agent.sh` was not touched.
- No browser smoke test was run in this pass; the rollback paths were verified
  by code trace and the existing retry coverage.

## Blockers and READ-ONLY notes

- `app/lib/api.ts` remains READ-ONLY; `apiGet`/`apiSend` still exist, but no
  active component calls them. The legacy READ-ONLY `NotificationContext.tsx`
  still uses them and is not mounted.
- Admin create/edit/deactivate/serve/remove still receive `404`/`405` until the
  READ-ONLY backend item (section E) adds the missing route handlers.
- The per-queue `ownedOrgIds`/`adminQueueIds` signal is still unavailable, so
  the dashboard continues to treat every loaded active queue as manageable.

## Exact next item

- [ ] Add a single source of queue status copy/badges shared by dashboard,
  queue status, and history.