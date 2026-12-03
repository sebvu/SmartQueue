# Handoff

## Progress

- Closed the history loading/error/empty item in section C.
- Removed the `mockHistory` seed from `/history`; the page now starts empty and fetches the signed-in user's history from `/api/me/history` with `apiRequest`.
- Added distinct `loading | ready | signed-out | error` states:
  - Loading renders reduced-motion-aware skeleton rows with a live-region label.
  - A `401` renders a signed-out card with a sign-in link.
  - Server/network failures render an alert banner with the server message and a "Try again" retry, plus an unavailable empty state.
  - A successful response with no visits now reaches the real "No history yet" empty state.
- The summary line reflects loading, signed-out, error, empty, and visit counts.
- Added focus styling for the empty-state action and the error banner styles.

## Current state

- `npx tsc --noEmit` passes.
- `npx eslint app/history/page.tsx` passes.
- Touched files: `app/history/page.tsx`, `app/ui/history/history.module.css`, `PROGRESS-LOGIC.md`, `HANDOFF.md`.
- No READ-ONLY, backend, schema, or `agent.sh` changes.

## Blockers and READ-ONLY notes

- None for this item.
- Still pending from section A: `/api/auth/me` only returns the account role, so per-queue owner/admin detection needs the READ-ONLY backend change tracked there.

## Exact next item

- [ ] Replace `mockNotifications` seeding in `NotificationContext` with a real initial fetch, loading/error state, and a refresh path; clear notifications on logout.