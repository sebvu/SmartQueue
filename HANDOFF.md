# Handoff

## Progress

- Made the Profile email explicitly read-only in both places it appears:
  the account-details row now shows a "Read-only" badge next to the address,
  and the edit card includes a read-only email input with an explanatory hint.
- Updated the edit-card intro so it no longer implies email can be changed
  through the form.

## Current state

- `npx tsc --noEmit` passes.
- `npx eslint app/profile/page.tsx` passes. ESLint ignores the CSS module
  (expected, no matching configuration).
- Touched files: `app/profile/page.tsx`,
  `app/ui/profile/profile.module.css`.
- No email-change endpoint exists: the READ-ONLY
  `app/api/me/profile/route.ts` PATCH handler accepts only `fullName`,
  `phone`, and `preferences`.

## Blockers and READ-ONLY notes

- No blockers for this item.
- Supporting a real email change would need a READ-ONLY route/service change.
- Blanking a field still keeps the old value because the READ-ONLY route's
  `parseBody` treats `null`/`""` as missing; the form hint documents this.
- `app/lib/**` and `app/api/**` remain READ-ONLY.

## Exact next item

- [ ] Show account role and, for admins, the queues/orgs they can manage.
  Note: `/api/auth/me` currently returns only the account-level role, so the
  owned-org/admin-queue half will need the READ-ONLY `/api/auth/me` expansion
  tracked in section E unless it can be derived from existing `/api/queues`.