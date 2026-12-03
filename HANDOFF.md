# Handoff

## Progress

- Closed the dashboard loading/error/retry item in section C.
- Replaced the dashboard's `apiGet` calls with `apiRequest` so HTTP status and the server message survive. The dashboard state is now `loading | ready | signed-out | error` instead of a single nullable payload.
- A `401` from either endpoint renders a distinct "You're signed out" card with a sign-in link instead of a false "not in a queue" screen.
- Any other failure (or a mixed result) renders an alert banner with the failure message and a "Try again" button that re-runs both loads. Sample data remains only behind that explicit banner.
- A successful response with no entry still renders the normal "You're not in a queue" state.
- Loading now uses skeleton lines with visually hidden live-region labels; the pulse respects `prefers-reduced-motion`.
- Added focus styling for the sign-in link.

## Current state

- `npx tsc --noEmit` passes.
- `npx eslint app/user-dashboard/page.tsx` passes.
- Touched files: `app/user-dashboard/page.tsx`, `app/ui/user-dashboard/user-dashboard.module.css`, `PROGRESS-LOGIC.md`, `HANDOFF.md`.
- No READ-ONLY, backend, schema, or `agent.sh` changes.

## Blockers and READ-ONLY notes

- None for this item.
- Still pending from section A: `/api/auth/me` only returns the account role, so per-queue owner/admin detection needs the READ-ONLY backend change tracked there.

## Exact next item

- [ ] Replace the `mockHistory` seed in `/history` with a loading/error/empty flow; the current mock makes the real empty state unreachable.