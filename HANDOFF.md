# Handoff

## Progress

- Added `app/ui/SessionProvider.tsx`, a client session store backed by `GET /api/auth/me`. It exposes `{ user, role, loading, refresh, logout }`; tokens stay in the HttpOnly session cookie and are never stored in JS.
- Wrapped the existing providers in `app/layout.tsx` with `SessionProvider` while preserving the old `NotificationProvider` -> `QueueProvider` -> `AppShell` / `Toast` order and placement.
- Updated `app/ui/Sidebar.tsx` so the Account group hides when signed out and the Admin group only shows for `role === "ADMIN"`.
- Added an auth guard in `app/ui/AppShell.tsx`: `/` and `/registration` stay public, every other route renders a session skeleton until `GET /api/auth/me` resolves, and unauthenticated visitors are `router.replace`d to `/registration`. The guard keeps the skeleton up during the redirect so protected content never flashes.
- Added matching guard/skeleton styles (token-based spinner, pulsing bars, `prefers-reduced-motion` fallback) in `app/ui/app-shell/app-shell.module.css`.

## Current state

- `npx tsc --noEmit` passes.
- `npx eslint app/ui/AppShell.tsx` passes.
- Protected routes now wait for the session and redirect signed-out visitors. Public routes still render immediately and are not guarded.
- There is no inverse guard yet: an already authenticated visitor can still load `/registration` and the public landing content.

## Blockers and READ-ONLY notes

- `/api/auth/me` returns only the account-level `role`. Users who own or administer a specific queue but have `role === "USER"` cannot be recognized in the Sidebar yet. Fixing this needs the READ-ONLY backend change tracked in section A ("Expose the caller's owned org ids and admin queue ids...").
- `app/lib/NotificationContext.tsx` and `app/lib/QueueContext.tsx` are READ-ONLY and still fetch/seed independently of session state; clearing them on logout is scheduled in a later item.

## Exact next item

- [ ] Add the inverse guard on `/registration` and the public landing: authenticated users go to `/user-dashboard` (or the decided landing target).