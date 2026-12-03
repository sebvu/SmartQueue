# Handoff

## Progress

- Closed the dashboard service-name item in section C.
- Verified the id alignment: `toService` maps server `queueId` to `Service.id`, and `toCurrentEntry` maps the same `queueId` to `entry.serviceId`, so the queue-list lookup matches real server ids instead of `mockServices.find`.
- The displayed name resolves in a deliberate order: the freshly loaded queue list by server id, then the entry's embedded queue summary, then neutral "Your queue" copy.
- Kept the entry summary as a fallback because `/api/queues` hides deactivated queues, so a current entry can outlive its queue's list presence.
- `mockServices` remains only in the explicit offline/demo fallback path.

## Current state

- `npx tsc --noEmit` passes.
- `npx eslint app/user-dashboard/page.tsx` passes.
- Touched files: `app/user-dashboard/page.tsx`, `PROGRESS-LOGIC.md`, `HANDOFF.md`.
- No READ-ONLY, backend, schema, or `agent.sh` changes.

## Blockers and READ-ONLY notes

- None for this item.

## Exact next item

- [ ] Add loading, error, and retry states to the dashboard; distinguish "not signed in", "not in a queue", and "request failed".