# Handoff

## Progress

- Closed the `SERVING`/completed transition item in section C.
- `/queue-status` no longer drops a served user straight to "not in a queue". When an active entry disappears, `app/ui/useQueueState.ts` checks `/api/me/history` for that exact entry id; only an outcome of `served` produces the confirmation, so a manual leave or staff removal still lands on the normal empty state.
- The confirmation names the queue and served time, links to Join Queue and History, and can be dismissed with "Done". It auto-hides 5 minutes after the visit ended.
- A recent served visit (within the same 5-minute window) is restored from history after a page reload, so the confirmation survives a refresh without reviving old visits.
- No READ-ONLY, backend, schema, or `agent.sh` changes. `QueueContext` stays untouched; the behavior is layered in the existing client hook.

## Current state

- `npx tsc --noEmit` passes.
- `npx eslint app/ui/useQueueState.ts app/queue-status/page.tsx` passes.
- Touched files: `app/ui/useQueueState.ts`, `app/queue-status/page.tsx`, `app/ui/queue-status/queue-status.module.css`, `PROGRESS-LOGIC.md`, `HANDOFF.md`.

## Blockers and READ-ONLY notes

- `app/lib/QueueContext.tsx` and `app/lib/apiMappers.ts` remain READ-ONLY. The entry's `SERVING` status still maps to `almost_ready`, so the served confirmation relies on history rather than an explicit `served` entry status.
- `/api/me/entries` still excludes `COMPLETED`; there is no "recently served" endpoint. History is the available source of truth.
- Per-queue owner/admin detection still depends on the pending READ-ONLY `/api/auth/me` change from section A.

## Exact next item

- [ ] In `/join-queue`, honor the `?service=<id>` query parameter that the dashboard already generates.