# Handoff

## Progress

- Completed the registration mode-switch cleanup from section B.
- `Login` and `Register` are now rendered with an explicit `key` tied to the active mode. Switching login/register remounts the form, so stale field values, `touched` flags, and local/server error banners from a failed submit never carry across modes.
- `handleLogout` on the signed-in shortcut now resets the mode back to `login`, so the anonymous flow cannot drop into a previously selected register form.
- `toggleMode` also clears the `loggingOut` flag defensively.

## Current state

- `npx tsc --noEmit` passes.
- `npx eslint app/registration/page.tsx` passes.
- Touched files: `app/registration/page.tsx`, `PROGRESS-LOGIC.md`, `HANDOFF.md`.
- No READ-ONLY, backend, schema, or `agent.sh` changes.

## Blockers and READ-ONLY notes

- None for this item.

## Exact next item

- [ ] Replace the hard-coded `mockQueueEntry` / `mockServices` in `app/user-dashboard/page.tsx` with `/api/me/entries` plus `/api/queues`; keep sample data only as an explicit offline/demo fallback.