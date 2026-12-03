# Handoff

## Progress

- Completed section G: "Refresh the notification bell after mutations on the
  Notifications page."
- `NotificationProvider.runMutation` now calls `refresh()` after a successful
  mark-one or mark-all mutation, so the shared unread count and the bell badge
  reconcile with the server after the optimistic update.
- The optimistic badge update and the existing rollback-on-failure behaviour are
  unchanged; the background poll still pauses while a mutation is in flight.

## Current state

- `git status` was clean before the item.
- `npx tsc --noEmit` passes.
- `npx eslint app/ui/NotificationProvider.tsx` passes.
- Changed: `app/ui/NotificationProvider.tsx`, `PROGRESS-LOGIC.md`, and this
  handoff.
- No READ-ONLY files were edited and `agent.sh` was not touched.
- No browser smoke test was run in this pass; the provider compiles, lints, and
  was inspected by diff.

## Blockers and READ-ONLY notes

- Admin create/edit/deactivate/serve/remove still receive `404`/`405` until the
  READ-ONLY backend item (section E) adds the missing route handlers.
- The per-queue `ownedOrgIds`/`adminQueueIds` signal is still unavailable, so
  the dashboard continues to treat every loaded active queue as manageable.

## Exact next item

- [ ] Verify all queue links use `queueId` consistently after the admin/legacy
  route cleanup.