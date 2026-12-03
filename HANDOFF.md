# Handoff

## Progress

- Attempted the "Service Next User" item and marked it `- [-]`: it targets
  `POST /api/queues/:queueId/serve-next`, which has no READ-ONLY route file yet.
- Replaced the legacy `api/serveUser` call in
  `app/admin-dashboard/page.tsx` with a session-backed
  `POST /api/queues/:queueId/serve-next` request that sends no body.
- The manage view now disables the button as "Serving..." during the request
  and maps `400`, `403`, `404`/`405`, and `409` to specific messages in an alert
  banner. The current line stays visible after a failure.
- A successful serve reloads the live entries list (new serving person and
  positions) and refreshes `/api/queues` so the length matches the server.
- Added `serving`/`serveError` props to `ManageQueue`, reusing the existing
  `admin-dashboard__status-error` styling. No new CSS was needed.

## Current state

- `npx tsc --noEmit` passes.
- `npx eslint app/admin-dashboard/page.tsx` passes.
- `git diff` inspected; only `app/admin-dashboard/page.tsx` changed.
- No READ-ONLY files were edited and `agent.sh` was not touched.
- Because `app/api/queues/[queueId]/serve-next/route.ts` is missing, the button
  currently receives `404` and shows "The serve-next endpoint is not available
  yet." with the line still on screen.

## Blockers and READ-ONLY notes

- `app/lib/**` and `app/api/**` remain READ-ONLY.
- `app/api/queues/[queueId]/serve-next/route.ts` needs a `POST` that calls
  `requireQueueAdmin`, advances the line through the service layer, notifies
  the serving and next users, and returns the served entry; this is already
  listed in section E's backend item.
- `GET /api/queues/:queueId/entries` is also still missing, so the automatic
  refresh after a successful serve will surface the waiting-list error until
  both handlers exist.
- Queue creation, toggle, deactivation, editing, and the waiting-list load
  remain blocked on the missing `POST` / `PATCH` / entries handlers (all
  `- [-]`).
- `/api/auth/me` still only returns the account role, so owned orgs and
  per-queue admin ids remain unavailable.

## Exact next item

- [ ] Wire per-user "Remove" to `DELETE /api/queues/:queueId/entries/:entryId`
  and refresh. File: `app/admin-dashboard/page.tsx` (`removeUser`, which still
  only updates local state). The DELETE route is READ-ONLY and missing, so
  prepare the UI with serving/error/rollback handling and mark it `- [-]` if
  that is unchanged.