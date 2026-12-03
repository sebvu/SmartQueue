# Handoff

## Progress

- Turned the `/home` "Sign Up" `<button>` into a real `next/link` CTA.
- The target is `/registration` for signed-out visitors and `/user-dashboard` for signed-in users, using `useSession().user`.
- The label mirrors the destination ("Sign Up" / "Open dashboard"), and `home.module.css` adds `text-decoration: none` so the link keeps the button appearance.

## Current state

- `npx tsc --noEmit` passes.
- `npx eslint app/home/page.tsx` passes.
- Touched files: `app/home/page.tsx`, `app/ui/home/home.module.css`, `PROGRESS-LOGIC.md`, `HANDOFF.md`.
- No READ-ONLY, backend, schema, or `agent.sh` changes.

## Blockers and READ-ONLY notes

- None for this item.
- `AppShell` already inverse-guards signed-in users from `/home`, so the signed-in CTA is a fallback for the brief client render and direct navigation; the guard still wins.
- Login and registration still `router.push("/home")`; pointing them at `/user-dashboard` directly is the next backlog item.
- The account-level role from `/api/auth/me` is still the only admin signal; per-queue owner/admin visibility remains blocked on the READ-ONLY endpoint change tracked in section E/F.

## Exact next item

- [ ] Point successful login and registration at `/user-dashboard`, not the `/home` placeholder.