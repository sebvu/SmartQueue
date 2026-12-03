# Handoff

## Progress

- Completed section F: "Surface `403` and `409` messages verbatim instead of a
  generic failure."
- Added `app/ui/apiError.ts` with `apiErrorMessage(result, fallback,
  statusFallbacks)`: the server message always wins, so `403` permission and
  `409` conflict copy pass through verbatim; a status-specific hint is next and
  the generic fallback is last.
- Applied it to every admin list/create/edit/toggle/deactivate/serve/remove/
  entries error, plus profile load/save/manageable queues, history,
  notifications, the dashboard load, and `/join-queue` service loading.
- `/join-queue` now uses `apiRequest` instead of `apiGet`, because `apiGet`
  discarded the status and server message and collapsed every failure to one
  generic sentence.
- Profile's manageable-queue failure now renders the returned message instead
  of a fixed sentence.

## Current state

- `git status` was clean before the item.
- `npx tsc --noEmit` passes.
- `npx eslint` passes on all touched files.
- Changed: `app/ui/apiError.ts`, `app/admin-dashboard/page.tsx`,
  `app/join-queue/page.tsx`, `app/profile/page.tsx`, `app/history/page.tsx`,
  `app/user-dashboard/page.tsx`, `app/ui/NotificationProvider.tsx`,
  `PROGRESS-LOGIC.md`, and this handoff.
- No READ-ONLY files were edited and `agent.sh` was not touched.

## Blockers and READ-ONLY notes

- Admin create/edit/deactivate/serve/remove still receive `404`/`405` until the
  READ-ONLY backend item (section E) adds the missing route handlers; the UI
  already handles those statuses and rolls back.
- `403`/`409` copy is now preserved wherever a response is read. The remaining
  notification read/read-all mutations still use `apiSend` and ignore its
  response entirely, which is the next item.
- The per-queue `ownedOrgIds`/`adminQueueIds` signal is still unavailable from
  `/api/auth/me`, so the dashboard continues to treat every loaded active queue
  as manageable.

## Exact next item

- [ ] Make `apiGet`/`apiSend` callers handle real failures; `apiGet` currently collapses `401`, `404`, `500`, and network errors into `null`.