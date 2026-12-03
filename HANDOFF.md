# Handoff

## Progress

- Verified the public shell stays free of account/admin navigation until a session exists.
- `AppShell` already returns a dedicated `app-shell--public` shell for `/` and `/registration` with no `Sidebar` or `UserHeader`, so public pages cannot show account or admin nav.
- The inverse guard keeps public content behind `SessionGuard` while a session resolves or an authenticated user is redirected to `/user-dashboard`.
- `Sidebar` also filters out the Account group without a user and the Admin group unless the role is `ADMIN`, as defense in depth for any future shell reuse.

## Current state

- No application files needed changes; this item was already satisfied by the inverse-guard work in `4f810c4`.
- `npx tsc --noEmit` passes.
- Touched files: `PROGRESS-LOGIC.md`, `HANDOFF.md`.
- No READ-ONLY, backend, schema, or `agent.sh` changes.

## Blockers and READ-ONLY notes

- `AppShell` treats only `/` and `/registration` as public. `/home` is protected and redirects signed-out visitors to `/registration`; whether the root route or `/home` becomes the real landing page is still open in section B.
- The account-level role from `/api/auth/me` is still the only admin signal; per-queue owner/admin visibility remains blocked on the READ-ONLY endpoint change tracked in section E/F.

## Exact next item

- [ ] Persist the sidebar open/closed preference (the current state resets on every reload).