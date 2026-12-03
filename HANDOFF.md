# Handoff

## Progress

- Closed the polling/visibility-refresh item in section C.
- Added `app/ui/useLiveRefresh.ts`, a shared client hook that refreshes on a 20s interval, on `visibilitychange` when the tab becomes visible, and on window focus.
- The hook skips hidden tabs, coalesces the focus/visibility pair (4s minimum gap), and skips overlapping runs, so background tabs stay quiet and slow requests cannot stack.
- `NotificationProvider` now polls `/api/me/notifications` only while a signed-in session exists. Background loads keep the current list and status instead of flashing the skeleton; the first load still shows the normal loading state.
- `/queue-status` calls the same hook with `refreshQueue`, so position and "almost ready" changes arrive without a manual click. The page only renders the full skeleton on the first load and shows a `role="status"` "Refreshing queue status..." line during background refreshes.
- Notifications continue to be loaded through the existing provider; no new endpoints or backend changes were needed.

## Current state

- `npx tsc --noEmit` passes.
- `npx eslint` passes on all touched files.
- Touched files: `app/ui/useLiveRefresh.ts` (new), `app/ui/NotificationProvider.tsx`, `app/queue-status/page.tsx`, `PROGRESS-LOGIC.md`, `HANDOFF.md`.
- No READ-ONLY, backend, schema, or `agent.sh` changes. `app/lib/QueueContext.tsx` remains untouched; polling is attached at its consumer because `app/lib/**` is READ-ONLY.

## Blockers and READ-ONLY notes

- None for this item.
- Still pending from section A: `/api/auth/me` only returns the account role, so per-queue owner/admin detection needs the READ-ONLY backend change tracked there.
- Next item also depends on the READ-ONLY `QueueContext`: the 401/signed-out state has to be derived at the consumer or via a wrapper unless `app/lib/**` is opened up.

## Exact next item

- [ ] Rework `QueueContext` so `401` and "not in any queue" are different states; the current single `error` string cannot tell them apart.