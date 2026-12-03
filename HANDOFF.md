# Handoff

## Progress

- Added a profile edit form for `fullName`, `phone`, and `preferences` that
  calls `PATCH /api/me/profile` and refreshes the details from the response.
- Per-field client validation mirrors the route limits (100/30/1000), and
  server `error.fields` are mapped back onto the matching fields with
  `aria-invalid` and `aria-describedby`.
- Saving disables the button ("Saving...") and a live "Profile saved."
  confirmation appears on success; network/server failures surface the message.
- The details card now also shows phone and preferences, with "Not set"
  fallbacks, and email is explicitly described as read-only.

## Current state

- `npx tsc --noEmit` passes.
- `npx eslint app/profile/page.tsx` passes with no warnings or errors.
- Touched files: `app/profile/page.tsx`,
  `app/ui/profile/profile.module.css`.
- Blanking a field currently keeps the old value because the READ-ONLY route's
  `parseBody` treats `null`/`""` as missing; the form hint documents this.

## Blockers and READ-ONLY notes

- No blockers for this item.
- Clearing `phone`/`fullName` back to empty would need a READ-ONLY route change.
- `app/lib/**` and `app/api/**` remain READ-ONLY.

## Exact next item

- [ ] Keep email display read-only unless an email-change endpoint is added;
  label it as such.