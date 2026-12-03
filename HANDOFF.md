# Handoff

## Progress

- Closed the `?service=<id>` item in section C.
- `/join-queue` now reads the `service` query parameter with `useSearchParams`, preselects that service once `/api/queues` resolves, and shows a notice when the linked service no longer exists.
- A closed service from the link is still preselected so its details render and the Join button stays disabled; manual selection is unaffected.
- The page is split into a suspense-wrapped content component with a matching loading fallback, so the App Router static build can prerender the search-param consumer safely.
- No READ-ONLY, backend, schema, or `agent.sh` changes.

## Current state

- `npx tsc --noEmit` passes.
- `npx eslint app/join-queue/page.tsx` passes.
- Touched files: `app/join-queue/page.tsx`, `PROGRESS-LOGIC.md`, `HANDOFF.md`.

## Blockers and READ-ONLY notes

- `app/lib/**` (including `api.ts` and `apiMappers.ts`) and `app/api/**` remain READ-ONLY. This item stayed inside the client route.
- `apiGet` still collapses non-OK responses into `null`; the page reports a generic load failure, which is tracked later under section G.
- Per-queue owner/admin detection still depends on the pending READ-ONLY `/api/auth/me` change from section A.

## Exact next item

- [ ] Add an unauthenticated state to `/join-queue` and `/queue-status` (the guards should normally catch it, but direct API failures still need a message and retry).