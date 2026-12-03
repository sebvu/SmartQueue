# Handoff

## Progress

- Attempted the per-user "Remove" item and marked it `- [-]`: it targets
  `DELETE /api/queues/:queueId/entries/:entryId`, which has no READ-ONLY route
  file yet (`app/api/queues/[queueId]/entries/**` does not exist).
- Added a local `deleteRequest` helper in `app/admin-dashboard/page.tsx` because
  the READ-ONLY `apiRequest` only types `GET`, `PATCH`, and `POST`. It mirrors
  `ApiResult` so the screen still gets a status and server message.
- Remove now clears the row and decrements the queue length optimistically,
  disables only the clicked button as "Removing...", and restores the previous
  users and length if the request fails.
- `403`, `404`/`405`, `409`, and generic failures map to specific-or-verbatim
  messages in an alert banner. Success reloads the entries line and
  `/api/queues` so positions and length come back from the server.

## Current state

- `npx tsc --noEmit` passes.
- `npx eslint app/admin-dashboard/page.tsx` passes.
- `git diff` inspected; only `app/admin-dashboard/page.tsx` changed.
- No READ-ONLY files were edited and `agent.sh` was not touched.
- Because the DELETE route is missing, the button currently receives `404`/`405`
  and shows "The remove endpoint is not available yet." while the row rolls back.

## Blockers and READ-ONLY notes

- `app/lib/**` and `app/api/**` remain READ-ONLY.
- `app/api/queues/[queueId]/entries/[entryId]/route.ts` needs a `DELETE` that
  calls `requireQueueAdmin`, verifies the entry belongs to the queue, moves it to
  `REMOVED`, and returns the updated position/length; this is already covered by
  section E's backend item.
- `GET /api/queues/:queueId/entries` is also still missing, so the automatic
  reload after a successful remove will surface the waiting-list error until
  both handlers exist.
- Queue creation, toggle, deactivation, editing, the waiting-list load, and
  serve-next remain blocked on the missing `POST` / `PATCH` / entries /
  serve-next handlers (all `- [-]`).
- `/api/auth/me` still only returns the account role, so owned orgs and
  per-queue admin ids remain unavailable.

## Exact next item

- [ ] Add loading, empty, error, and permission states to the admin
  list/panel/manage views. File: `app/admin-dashboard/page.tsx` (queue list,
  `Panel`, and `ManageQueue`). The manage view already has entries/error states;
  audit the queue-list and panel views and add the missing loading/error/
  permission variants without touching READ-ONLY routes.