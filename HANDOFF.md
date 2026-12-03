# Handoff

## Progress

- Added `app/ui/SessionProvider.tsx`, a client session store backed by `GET /api/auth/me`. It exposes `{ user, role, loading, refresh, logout }`; tokens stay in the HttpOnly session cookie and are never stored in JS.
- Wrapped the existing providers in `app/layout.tsx` with `SessionProvider` while preserving the old `NotificationProvider` -> `QueueProvider` -> `AppShell` / `Toast` order and placement.
- Updated `app/ui/Sidebar.tsx` so the Account group hides when signed out and the Admin group only shows for `role === "ADMIN"`.
- Marked the pinned sidebar admin-visibility item plus the session provider, provider wrapper, and admin-visibility backlog items as done.

## Current state

- `npx tsc --noEmit` passes.
- `npx eslint app/ui/SessionProvider.tsx app/ui/Sidebar.tsx app/layout.tsx` passes.
- There is still no route guard: signed-out visitors can load non-public routes directly, but the sidebar no longer offers Account/Admin navigation in that state.
- Session-aware queue/notification clearing and post-auth refresh are not wired yet.

## Blockers and READ-ONLY notes

- `/api/auth/me` returns only the account-level `role`. Users who own or administer a specific queue but have `role === "USER"` cannot be recognized in the Sidebar yet. Fixing this needs the READ-ONLY backend change tracked in section A ("Expose the caller's owned org ids and admin queue ids...").
- `app/lib/NotificationContext.tsx` and `app/lib/QueueContext.tsx` are READ-ONLY and still fetch/seed independently of session state; clearing them on logout is scheduled in a later item.

## Exact next item

- [ ] Add a route guard in `AppShell`: public routes stay `/` and `/registration`; every other route redirects unauthenticated users to `/registration` and waits (skeleton/loading) instead of flashing content.