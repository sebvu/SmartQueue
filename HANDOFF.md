# Handoff

## Progress

- Completed the multi-organization selection item in the admin create flow.
- `app/admin-dashboard/page.tsx` now derives distinct `orgId` values from the
  loaded queue list. A single org is preselected automatically; when the list
  spans more than one org, the create form shows a required "Organization"
  select and refuses submission until one is chosen.
- The create POST sends the chosen (or sole) queue org instead of always
  `queues[0]`. A stale selection falls back to `null` when its org disappears
  from the list, and the explicit-choice message covers the multi-org case.
- No new CSS was needed; the select reuses the existing `form-field` block.

## Current state

- `npx tsc --noEmit` passes.
- `npx eslint app/admin-dashboard/page.tsx` passes.
- `git diff --check` passes; only `app/admin-dashboard/page.tsx` and
  `PROGRESS-LOGIC.md` changed (plus this handoff).
- No READ-ONLY files were edited and `agent.sh` was not touched.

## Blockers and READ-ONLY notes

- `app/lib/**` and `app/api/**` remain READ-ONLY.
- Queue creation still receives `405` in practice because `app/api/queues/route.ts`
  (READ-ONLY) exports only `GET`; the same applies to toggle/deactivate/edit,
  the entries list, serve-next, and remove.
- `/api/auth/me` still returns only the account role, so orgs are derived from
  the loaded queues rather than the caller's owned org ids.
- The next two items are both backend/READ-ONLY and should be marked `- [-]`
  with notes rather than implemented here.

## Exact next item

- [ ] **(backend, READ-ONLY)** Implement the missing admin endpoints: `POST /api/queues`, `PATCH /api/queues/:queueId`, `GET /api/queues/:queueId/entries`, `POST /api/queues/:queueId/serve-next`, `DELETE /api/queues/:queueId/entries/:entryId`, all using `requireOrgOwner` / `requireQueueAdmin`, `parseBody`, and the service layer.