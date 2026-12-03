# Handoff

## Progress

- Attempted the queue-creation item and marked it `- [-]`: it needs the missing
  `POST /api/queues` route, which lives in READ-ONLY `app/api/queues/route.ts`.
- Prepared the UI side anyway. The admin create handler now posts to
  `/api/queues` with `orgId`, `name`, `description`,
  `expectedDurationMinutes`, `priorityLevel`, and `maxCapacity`.
- Added priority (LOW/MEDIUM/HIGH) and max-capacity controls to the create form
  instead of the old hard-coded `LOW` / `50` values.
- Added input trimming, a required-fields guard, a `Creating...` disabled state
  to prevent double submits, status-specific `400`/`403` messages, and a list
  refresh after success. Reset the new fields after a successful create.

## Current state

- `npx tsc --noEmit` passes.
- `npx eslint app/admin-dashboard/page.tsx` passes with the one pre-existing
  `deleteQueue` unused warning.
- `git diff` inspected; only `app/admin-dashboard/page.tsx` changed.
- No READ-ONLY files were edited and `agent.sh` was not touched.
- Because the endpoint is still missing, creating a queue now returns `405`
  ("Could not create the queue.") until the backend lands. This is a temporary
  regression from the working legacy `../api/addQueue` call.

## Blockers and READ-ONLY notes

- `app/lib/**` and `app/api/**` remain READ-ONLY.
- `app/api/queues/route.ts` only exports `GET`. It needs a `POST` that reads
  `orgId` + queue fields with `parseBody`, calls `requireOrgOwner`, inserts the
  queue, and returns `201`; this is already listed in section E's backend item.
- No endpoint exposes owned organizations, so the create still derives `orgId`
  from the first loaded queue. Exact org selection remains a later item.
- Waitlist/current-serving data still depends on the missing
  `GET /api/queues/:queueId/entries` endpoint.

## Exact next item

- [ ] Replace the local-only open/close toggle with `PATCH /api/queues/:queueId`
  `{ isOpen }`, roll back the UI on failure, and refresh.
  File: `app/admin-dashboard/page.tsx` (`updateQueueStatus`). This also needs a
  READ-ONLY `PATCH` handler in `app/api/queues/[queueId]/route.ts`, which does
  not exist yet.