# Handoff

## Progress

- Attempted the admin open/close item and marked it `- [-]`: it targets
  `PATCH /api/queues/:queueId`, which lives in READ-ONLY
  `app/api/queues/[queueId]/route.ts`. That file currently only exports `GET`.
- Prepared the UI side anyway. `updateQueueStatus` in
  `app/admin-dashboard/page.tsx` now calls the new endpoint with `{ isOpen }`
  instead of legacy `../api/editQueue`.
- Added an optimistic toggle with a per-row `Saving...` disabled state. Any
  failure restores the previous `isOpen`, and a `403`/`409` message (or a
  queue-specific fallback) appears in an alert banner above the list.
- A successful toggle reloads `/api/queues` so the row reflects server state.
- The toggle label now says "Open Queue" / "Close Queue" instead of "Open/Close".
- Added the `admin-dashboard__status-error` BEM block to the page CSS module,
  reusing existing tokens.

## Current state

- `npx tsc --noEmit` passes.
- `npx eslint app/admin-dashboard/page.tsx` passes with the one pre-existing
  unused `deleteQueue` warning.
- `git diff` inspected; only `app/admin-dashboard/page.tsx` and
  `app/ui/admin-dashboard/admin-dashboard.module.css` changed.
- No READ-ONLY files were edited and `agent.sh` was not touched.
- Because the endpoint handler is still missing, toggling a queue now returns
  `405` ("Could not update ... Try again.") and rolls the row back until the
  backend lands. This is a temporary regression from the working legacy route.

## Blockers and READ-ONLY notes

- `app/lib/**` and `app/api/**` remain READ-ONLY.
- `app/api/queues/[queueId]/route.ts` only exports `GET`. It needs a `PATCH`
  that reads `{ isOpen }` with `parseBody`, calls `requireQueueAdmin`, updates
  the queue, and returns the updated queue; this is already listed in section
  E's backend item.
- The same missing `PATCH` blocks the next item (deactivation via
  `{ isActive: false }`), and it will also be needed by the later queue-edit
  item.
- Queue creation remains blocked on the missing `POST /api/queues`.
- Waitlist/current-serving data still depends on the missing
  `GET /api/queues/:queueId/entries` endpoint.

## Exact next item

- [ ] Wire the unused `deleteQueue` to `PATCH /api/queues/:queueId`
  `{ isActive: false }`, with confirmation and a deactivated/empty follow-up
  state.
  File: `app/admin-dashboard/page.tsx` (`deleteQueue`). Needs the same READ-ONLY
  `PATCH` handler as above; prepare the UI and mark it `- [-]` if it is still
  missing.