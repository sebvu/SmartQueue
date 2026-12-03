# Handoff

## Progress

- Attempted the admin deactivation item and marked it `- [-]`: it targets
  `PATCH /api/queues/:queueId`, which lives in READ-ONLY
  `app/api/queues/[queueId]/route.ts`. That file still only exports `GET`.
- Prepared the UI side anyway. `deleteQueue` in `app/admin-dashboard/page.tsx`
  now PATCHes `{ isActive: false }` instead of only filtering local state.
- Added an inline two-step confirmation ("Deactivate this queue?" with Confirm
  and Cancel) to both the queue panel and the manage view, plus a disabled
  "Deactivating..." state.
- The row is removed only after a successful response; a `403`, `404`, or other
  failure keeps the row and shows a specific error banner.
- Deactivating the last queue now renders a "No active queues" empty follow-up
  state explaining that deactivated queues are hidden until recreated.
- Added `admin-dashboard__confirm*` and `admin-dashboard__empty*` BEM classes to
  the page CSS module using existing tokens.

## Current state

- `npx tsc --noEmit` passes.
- `npx eslint app/admin-dashboard/page.tsx` passes (the old unused
  `deleteQueue` warning is gone).
- `git diff` inspected; only `app/admin-dashboard/page.tsx` and
  `app/ui/admin-dashboard/admin-dashboard.module.css` changed.
- No READ-ONLY files were edited and `agent.sh` was not touched.
- Because the endpoint handler is still missing, deactivating a queue now
  returns `405` ("Could not deactivate ... Try again.") until the backend lands.

## Blockers and READ-ONLY notes

- `app/lib/**` and `app/api/**` remain READ-ONLY.
- `app/api/queues/[queueId]/route.ts` only exports `GET`. It needs a `PATCH`
  that reads `{ isOpen }` and/or `{ isActive }` with `parseBody`, calls
  `requireQueueAdmin`, updates the queue, and returns the updated queue; this is
  already listed in section E's backend item.
- The same missing `PATCH` blocks the toggle (already `- [-]`), this
  deactivation item, and the next queue-edit item.
- Queue creation remains blocked on the missing `POST /api/queues`.
- Waitlist/current-serving data still depends on the missing
  `GET /api/queues/:queueId/entries` endpoint.

## Exact next item

- [ ] Add queue editing (name, description, duration, priority, capacity)
  through `PATCH /api/queues/:queueId`.
  File: `app/admin-dashboard/page.tsx` (new edit form, likely reusing the create
  form fields). Needs the same READ-ONLY `PATCH` handler as above; prepare the
  UI and mark it `- [-]` if it is still missing.