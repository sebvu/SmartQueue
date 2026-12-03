# Handoff

## Progress

- Added the account role to the Profile details card as a semantic badge
  ("Administrator" / "User").
- Added an "Account access" card. For `role === "ADMIN"` it loads
  `/api/queues`, groups the active queues by `orgId`, shows an open/closed
  badge per queue, and links to `/admin-dashboard`.
- Covered the new panel with skeleton, error/retry, and empty states so a
  failed queue fetch does not leave a dead card.
- Non-admins get a short explanation that queue management appears for
  administrators.

## Current state

- `npx tsc --noEmit` passes.
- `npx eslint app/profile/page.tsx` passes. ESLint still ignores the CSS
  module (no matching configuration), as before.
- Manually traced signed-in admin, signed-in user, signed-out, queue-load
  failure, and empty queue list paths.
- Touched files: `app/profile/page.tsx`,
  `app/ui/profile/profile.module.css`.
- No READ-ONLY files were edited.

## Blockers and READ-ONLY notes

- `/api/auth/me` only returns the account-level role, so the list means
  "every active queue" rather than a per-user manageable set. Organization
  names and real per-queue ownership need the READ-ONLY `/api/auth/me`
  expansion or the dedicated manageable-queues endpoint tracked in section E.
- `/api/queues` hides deactivated queues, so the list cannot show queues that
  would need reactivation until that endpoint supports it.
- `app/lib/**` and `app/api/**` remain READ-ONLY.

## Exact next item

- [ ] Add the logout action and link to Settings from Profile.
  Note: `useSession().logout` already exists and `/settings` is a valid route;
  this is a Profile UI-only change.