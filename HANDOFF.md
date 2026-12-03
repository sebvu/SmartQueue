# Handoff

## Progress

- Successful login (`app/ui/registration/login.tsx`) and registration (`app/ui/registration/register.tsx`) now navigate to `/user-dashboard` instead of the `/home` landing page.
- Both handlers still `await refresh()` before navigating, so the session boundary remounts queue/notification stores for the new account.
- `/home` remains the public landing route and the destination of the `/` redirect; only the post-auth redirect changed.

## Current state

- `npx tsc --noEmit` passes.
- `npx eslint app/ui/registration/login.tsx app/ui/registration/register.tsx` passes.
- Touched files: `app/ui/registration/login.tsx`, `app/ui/registration/register.tsx`, `PROGRESS-LOGIC.md`, `HANDOFF.md`.
- No READ-ONLY, backend, schema, or `agent.sh` changes.

## Blockers and READ-ONLY notes

- None for this item.
- The `/registration` inverse guard still redirects authenticated users to `/user-dashboard`, so the in-form push and the guard agree on the destination. The next item should make that guard visible to the user instead of racing it.

## Exact next item

- [ ] Show a "already signed in" shortcut on `/registration` rather than rendering the forms again.