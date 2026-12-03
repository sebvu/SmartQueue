# Handoff

## Progress

- Closed the "re-fetch after mutations" item in section C.
- `app/lib/QueueContext.tsx` is READ-ONLY, so the store itself still only stores the mutation payload. The reconciliation lives in `app/ui/useQueueState.ts`, which wraps the exposed actions:
  - `joinQueue` re-fetches `/api/me/entries` after a successful join before returning the success flag, so `/join-queue` navigates with confirmed server state.
  - `leaveQueue` always re-fetches after the leave call, so a failed leave and any server-side queue change are reflected instead of trusting local state.
- The same hook watches `NotificationProvider` for a newly arrived `status_change` notification (the signal produced by `serve-next`) and triggers a refresh immediately, so a served entry no longer waits for the 20s poll.
- `/join-queue` and `/queue-status` already consume these actions through `useQueueState`, so both pages get the new behavior without route changes.

## Current state

- `npx tsc --noEmit` passes.
- `npx eslint app/ui/useQueueState.ts` passes.
- Touched files: `app/ui/useQueueState.ts`, `PROGRESS-LOGIC.md`, `HANDOFF.md`.
- No READ-ONLY, backend, schema, or `agent.sh` changes.

## Blockers and READ-ONLY notes

- `app/lib/QueueContext.tsx` remains READ-ONLY. Ideally the refresh would live inside its actions, and `leaveQueue` would return a success flag so the wrapper could refresh only on success instead of always. The current wrapper compensates without touching the context.
- The `SERVING`/completed transition is still unresolved: `/api/me/entries` excludes `COMPLETED`, so a served entry drops to `not-in-queue` on the next refresh/poll.
- Per-queue owner/admin detection still depends on the pending READ-ONLY `/api/auth/me` change from section A.

## Exact next item

- [ ] Handle the `SERVING`/completed transition: `/api/me/entries` excludes `COMPLETED`, so a served user currently drops straight to "not in a queue"; decide whether to show a served confirmation and for how long.