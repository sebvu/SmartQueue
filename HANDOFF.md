# Handoff

## Progress

- Worked the next unchecked item (section E, admin backend endpoints) and
  marked it `- [-]` because it needs READ-ONLY backend edits.
- Audited every dependency without changing code: all admin callers already
  target the intended session-backed routes and handle `400`, `403`, `404`,
  `405`, and `409` with retry/rollback UI.
- Documented the exact implementation path in `PROGRESS-LOGIC.md`: add `POST`
  to `app/api/queues/route.ts`, `PATCH` to
  `app/api/queues/[queueId]/route.ts`, create the three missing entries /
  serve-next route files, and add a READ-ONLY service module built on the
  existing access, validation, repo, advance-queue, and notification helpers.
- Recorded the response shapes the UI already parses so a future implementer
  does not have to reverse-engineer `app/admin-dashboard/page.tsx`.

## Current state

- `git status` was clean before the item.
- `npx tsc --noEmit` passes.
- `git diff --check` passes.
- Only `PROGRESS-LOGIC.md` and this handoff changed; no application code was
  edited.
- No READ-ONLY files were edited and `agent.sh` was not touched.

## Blockers and READ-ONLY notes

- `app/api/**` and `app/lib/**` remain READ-ONLY under `PROMPT.md`, so the
  endpoint implementation cannot land in this pass.
- Missing handlers are `POST /api/queues`, `PATCH /api/queues/:queueId`,
  `GET /api/queues/:queueId/entries`, `POST /api/queues/:queueId/serve-next`,
  and `DELETE /api/queues/:queueId/entries/:entryId`.
- The service layer has user queue browsing/join/leave only; admin operations
  still need service wrappers around `requireOrgOwner` / `requireQueueAdmin`,
  `parseBody`, and the existing `repo` mutation helpers.

## Exact next item

- [ ] **(backend, READ-ONLY)** Expose the caller's owned org ids and admin queue ids (or a dedicated "manageable queues" endpoint) from `/api/auth/me`; today only the account-level `role` is returned.

This next item is also backend/READ-ONLY and should likewise be marked `- [-]`
unless backend edits are explicitly approved. `/api/auth/me` is
`app/api/auth/me/route.ts`; `getOwnedOrgIds()` and `getAdminQueueIds()` already
exist in `app/lib/server/access.ts` and only need to be added to the response
(plus a corresponding update to the client `User`/session shape, which lives
under READ-ONLY `app/lib/**` or must be mirrored locally).
