# Handoff

## Progress

- Added an "Account actions" card to the Profile page with:
  - an "Open Settings" link to `/settings`;
  - a "Log out" action using `useSession().logout()`, followed by
    `router.replace("/registration")`;
  - a disabled "Logging out..." state while the request is in flight.
- The session store already clears identity/version on logout, so
  `SessionBoundary` remounts and drops queue/notification state before the
  redirect.
- Added local focus-visible styling for the Settings link.

## Current state

- `npx tsc --noEmit` passes.
- `npx eslint app/profile/page.tsx` passes.
- Manually traced signed-in logout, the disabled in-flight state, and the
  Settings navigation; the signed-out branch stays unchanged.
- Touched files: `app/profile/page.tsx`,
  `app/ui/profile/profile.module.css`.
- No READ-ONLY files were edited.

## Blockers and READ-ONLY notes

- `/api/auth/me` still returns only the account-level role, so Profile access
  data means "every active queue" rather than a per-user manageable set.
  Org names/per-queue ownership need the READ-ONLY `/api/auth/me` expansion or
  a dedicated manageable-queues endpoint (tracked in section E).
- `/api/queues` hides deactivated queues, so they cannot appear in the Profile
  access list.
- `app/lib/**` and `app/api/**` remain READ-ONLY.

## Exact next item

- [ ] Replace the local `User` / `QueueOld` / `queueTest` classes with the
  shared server types and a typed front-end queue shape.
  File: `app/admin-dashboard/page.tsx`. Shared types live under
  `app/lib/**` (READ-ONLY, so import them instead of editing), beginning the
  admin-dashboard cleanup before the queue/toggle/edit wiring items.