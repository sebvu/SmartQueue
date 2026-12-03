# Handoff

## Progress

- Persisted the sidebar open/closed preference in `AppShell`.
- The preference is stored in `localStorage["smartqueue:sidebar-open"]` and lazily read on the client so a reload restores the prior state instead of resetting to open.
- Writes are best-effort and fall back to the open state when storage throws (for example, private browsing with storage disabled).
- The stored value is only consumed client-side; the shared `SessionGuard` still owns the first render, so hydration output is unchanged.

## Current state

- `npx tsc --noEmit` passes.
- `npx eslint app/ui/AppShell.tsx` passes.
- Touched files: `app/ui/AppShell.tsx`, `PROGRESS-LOGIC.md`, `HANDOFF.md`.
- No READ-ONLY, backend, schema, or `agent.sh` changes.

## Blockers and READ-ONLY notes

- None for this item.
- The account-level role from `/api/auth/me` is still the only admin signal; per-queue owner/admin visibility remains blocked on the READ-ONLY endpoint change tracked in section E/F.
- `AppShell` still treats only `/` and `/registration` as public; the landing-route decision remains open in section B.

## Exact next item

- [ ] Decide the root route: either make `/` redirect to `/home` or turn it into the real landing page; remove the "empty page on purpose" copy.