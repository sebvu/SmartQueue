# Handoff

## Progress

- Completed the hard-coded-id item in the admin dashboard.
- Queue creation no longer fabricates `q67<n>` ids or an `o0` org. It posts
  without `queueId` so the server generates one, then reloads `/api/queues` and
  renders only the ids and org ids returned by the server.
- The create request now sends `expectedDurationMinutes` (the key the legacy
  route actually reads) instead of `expectedDuration`, so the duration is no
  longer dropped.
- Added a creation error message: a failed POST keeps the form open and shows
  the server message, and a missing org is reported instead of creating an
  orphan queue.
- "Add user" now uses the real `userId` from the join response (falling back to
  the signed-in account id). "Service Next User" no longer sends the fake
  `u67`; the legacy route resolves the next person server-side.

## Current state

- `npx tsc --noEmit` passes.
- `npx eslint app/admin-dashboard/page.tsx` passes with one pre-existing
  warning (`deleteQueue` is still unused until its wiring item).
- `git diff` inspected; only `app/admin-dashboard/page.tsx` and
  `app/ui/admin-dashboard/admin-dashboard.module.css` changed.
- No READ-ONLY files were edited and `agent.sh` was not touched.

## Blockers and READ-ONLY notes

- `app/lib/**` and `app/api/**` remain READ-ONLY.
- No endpoint exposes the caller's owned organizations, so a create still uses
  the first loaded queue's `orgId` rather than the owner's organization. Exact
  org resolution depends on the READ-ONLY `/api/auth/me` expansion item in
  section E; multi-org selection is still the later item in section E.
- `POST /api/queues` does not exist yet, so creation still calls legacy
  `../api/addQueue`. Priority (`LOW`) and `maxCapacity` (`50`) are also still
  hard-coded until the create-endpoint item.
- `GET /api/queues/:queueId/entries` still does not exist, so waitlist users and
  the current-serving person remain local placeholders.

## Exact next item

- [ ] Replace local-only queue creation with `POST /api/queues` plus `orgId`,
  `name`, `description`, `expectedDurationMinutes`, `priorityLevel`,
  `maxCapacity`; handle `400`/`403` and refresh.
  File: `app/admin-dashboard/page.tsx`. The handler currently posts to legacy
  `../api/addQueue`; `POST /api/queues` needs to exist in the READ-ONLY
  `app/api/queues/route.ts` first.