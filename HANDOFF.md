# Handoff

## Progress

- Closed the "already in a queue" join guard item in section C.
- `/join-queue` now blocks joining both while an entry exists and while the
  entry is still being fetched, so the first render cannot race a server `409`.
- The Join button states why it is blocked ("Already in a queue" or "Checking
  your queue...") and the in-queue notice names the queue, offers an inline
  Leave Queue action, and links to `/queue-status` as the place to leave.
- The dashboard's open-services panel now says the current queue must be left
  first and links to the queue status page.
- No READ-ONLY, backend, schema, or `agent.sh` changes.

## Current state

- `npx tsc --noEmit` passes.
- `npx eslint app/join-queue/page.tsx app/user-dashboard/page.tsx` passes.
- Touched files: `app/join-queue/page.tsx`,
  `app/ui/join-queue/join-queue.module.css`, `app/user-dashboard/page.tsx`,
  `app/ui/user-dashboard/user-dashboard.module.css`, `PROGRESS-LOGIC.md`,
  `HANDOFF.md`.

## Blockers and READ-ONLY notes

- `app/lib/**` (including `QueueContext.tsx` and `api.ts`) and `app/api/**`
  remain READ-ONLY. The work stayed in client routes and reused
  `useQueueState`.
- `useQueueState` still derives `error` without exposing a structured `409`;
  if the server rejects a join for another reason the raw message falls through
  to the existing alert. Surfacing `403`/`409` verbatim stays tracked in
  section F.
- `apiGet` still collapses failed service-list responses to `null`; that stays
  tracked under section G.
- Per-queue owner/admin detection still depends on the pending READ-ONLY
  `/api/auth/me` change from section A.

## Exact next item

- [ ] Audit the legacy `/api/userQueue`, `/api/serveUser`, and `/api/editQueue`
  callers and migrate remaining screens to `/api/queues/*`.