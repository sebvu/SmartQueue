# Handoff

## Progress

- Closed the landing-route decision in section B: `/` now server-redirects to `/home` via `redirect()` instead of rendering the "empty page on purpose" placeholder.
- Added `/home` to `PUBLIC_ROUTES` in `AppShell`, so signed-out visitors see the landing page instead of being bounced to `/registration`. Signed-in visitors are still inverse-guarded to `/user-dashboard`.
- `app/page.module.css` is now unused by `app/page.tsx`; it was left in place because no deletion was needed.

## Current state

- `npx tsc --noEmit` passes.
- `npx eslint app/page.tsx app/ui/AppShell.tsx` passes.
- Touched files: `app/page.tsx`, `app/ui/AppShell.tsx`, `PROGRESS-LOGIC.md`, `HANDOFF.md`.
- No READ-ONLY, backend, schema, or `agent.sh` changes.

## Blockers and READ-ONLY notes

- None for this item.
- Login and registration still `router.push("/home")` and currently rely on the inverse guard to reach `/user-dashboard`; fixing those call sites directly is the next backlog item.
- The account-level role from `/api/auth/me` is still the only admin signal; per-queue owner/admin visibility remains blocked on the READ-ONLY endpoint change tracked in section E/F.

## Exact next item

- [ ] Make the `/home` "Sign Up" button a real link/action: `/registration` when signed out, `/user-dashboard` when signed in.