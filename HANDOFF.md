# Handoff

## Progress

- Completed the admin list/panel/manage state item.
- `QueueList` and `Panel` now receive `queuesLoading` / `queuesError` from the
  `/api/queues` fetch and render:
  - a polite loading status while the list loads;
  - a retryable `role="alert"` error, with permission copy for `403` and an
    expired-session message for `401`;
  - a real "No active queues" list empty state (the panel already had one).
- Background refreshes after mutations use `loadQueues(false)`, so the current
  list stays visible instead of flashing the loading state.
- `QueueLine` now tracks `forbidden`; a `403` on
  `/api/queues/:queueId/entries` renders a dedicated permission notice with a
  retry and changes the current-user label to "Unavailable". Other load failures
  keep the ordinary error banner. Successful reloads clear the permission flag.
- Added `list-message`, `list-error`, and `line-forbidden` BEM styles using the
  existing tokens. The existing account-level "Admin access required" state is
  unchanged.

## Current state

- `npx tsc --noEmit` passes.
- `npx eslint app/admin-dashboard/page.tsx` passes.
- `git diff --check` passes; only `app/admin-dashboard/page.tsx` and
  `app/ui/admin-dashboard/admin-dashboard.module.css` changed.
- No READ-ONLY files were edited and `agent.sh` was not touched.

## Blockers and READ-ONLY notes

- `app/lib/**` and `app/api/**` remain READ-ONLY.
- Queue creation, toggle, deactivation, editing, the waiting-list load, and
  serve-next/remove remain blocked on the missing `POST` / `PATCH` / entries /
  serve-next / DELETE handlers; those items stay `- [-]` and are covered by
  section E's backend item.
- `/api/auth/me` still only returns the account role, so owned orgs and
  per-queue admin ids remain unavailable.

## Exact next item

- [ ] Select an org when an owner controls more than one; use the queue's org
  for create calls. File: `app/admin-dashboard/page.tsx`. Today `orgId` is just
  `queues[0]?.orgId`, so creation can target the wrong org. Prefer an owner-scoped
  org list from `/api/auth/me` if available; otherwise derive distinct org ids
  from the loaded queues and require an explicit choice before create. Do not
  edit READ-ONLY routes.