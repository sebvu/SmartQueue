# Handoff

## Progress

- Attempted the admin waiting-list item and marked it `- [-]`: it targets
  `GET /api/queues/:queueId/entries`, which has no READ-ONLY route file yet
  (`app/api/queues/[queueId]/entries/route.ts` does not exist).
- Prepared the UI in `app/admin-dashboard/page.tsx`. Selecting a queue now
  fetches its live line and keeps it in a per-queue state record instead of the
  old local placeholder arrays.
- The manage view shows the waiting list with server positions and the current
  serving person separately, plus loading (`aria-busy`), genuine empty, and
  error-with-retry states.
- The parser accepts either `{ entries, serving }` or a flat entry array with
  the SERVING row included, so the eventual backend can return either shape.
- Joining still optimistically appends the signed-in account and then reloads
  the line; remove updates the local list and renumbers positions immediately.
- Added `admin-dashboard__line*` and `admin-dashboard__user-position` BEM
  classes to the page CSS module using existing tokens.

## Current state

- `npx tsc --noEmit` passes.
- `npx eslint app/admin-dashboard/page.tsx` passes.
- `git diff` inspected; only `app/admin-dashboard/page.tsx` and
  `app/ui/admin-dashboard/admin-dashboard.module.css` changed.
- No READ-ONLY files were edited and `agent.sh` was not touched.
- Because the endpoint handler is still missing, the manage view now shows
  "The waiting list endpoint is not available yet." with a retry instead of an
  empty list. Local join/remove rows stay visible behind that banner.

## Blockers and READ-ONLY notes

- `app/lib/**` and `app/api/**` remain READ-ONLY.
- `app/api/queues/[queueId]/entries/route.ts` needs a `GET` that calls
  `requireQueueAdmin` and returns the waiting line with positions plus the
  SERVING person (either shape the UI parser accepts); this is already listed
  in section E's backend item.
- The same missing route family blocks service-next and per-user removal.
- Queue creation, toggle, deactivation, and editing remain blocked on the
  missing `POST` / `PATCH` handlers (all `- [-]`).
- `/api/auth/me` still only returns the account role, so owned orgs and
  per-queue admin ids remain unavailable.

## Exact next item

- [ ] Wire "Service Next User" to `POST /api/queues/:queueId/serve-next` and
  refresh the entries list. File: `app/admin-dashboard/page.tsx`
  (`serviceNextUser`, which still calls legacy `api/serveUser`). The endpoint
  is READ-ONLY and still missing, so prepare the UI and mark it `- [-]` if that
  is unchanged.