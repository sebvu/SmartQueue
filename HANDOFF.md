# Handoff

## Progress

- Closed the 401 vs. "not in any queue" item in section C.
- `app/lib/QueueContext.tsx` is READ-ONLY, so the queue store was left untouched. A new `app/ui/useQueueState.ts` hook combines it with `useSession()` and derives an explicit `loading | signed-out | not-in-queue | error | in-queue` state.
- The signed-in session always wins over a stale queue error, so an expired cookie no longer renders as a broken queue. The global 401 interceptor in `SessionProvider` clears the session, which moves the derived state to `signed-out`.
- `in-queue` carries the entry and resolved service name, so consumers no longer need to re-check `queueEntry` separately.
- `/queue-status` now has distinct loading, signed-out (with sign-in link), load-error (with retry), real not-in-queue (with join link), and in-queue cards. A background refresh keeps the current card and shows "Refreshing...".
- `/join-queue` disables the select/join action from the derived `in-queue` state, names the current queue in the notice, shows a sign-in notice when signed out, and keeps join/leave action errors visible.

## Current state

- `npx tsc --noEmit` passes.
- `npx eslint` passes on all touched files.
- Touched files: `app/ui/useQueueState.ts` (new), `app/queue-status/page.tsx`, `app/join-queue/page.tsx`, `PROGRESS-LOGIC.md`, `HANDOFF.md`.
- No READ-ONLY, backend, schema, or `agent.sh` changes.

## Blockers and READ-ONLY notes

- `app/lib/QueueContext.tsx` remains READ-ONLY. Its `error` is still a single untagged string and it has no request-status field; classification lives entirely in the consumer hook. If `app/lib/**` is ever opened, moving the status into the context would be cleaner.
- Per-queue owner/admin detection still depends on the pending READ-ONLY `/api/auth/me` change from section A.
- The `SERVING`/completed transition is still unresolved: `/api/me/entries` excludes `COMPLETED`, so a served entry drops to `not-in-queue` on the next poll.

## Exact next item

- [ ] Re-fetch the entry after `joinQueue`/`leaveQueue` and after `serve-next` notifications, rather than trusting only the mutation response.