# Handoff

## Progress

- Completed section G: "Verify all queue links use `queueId` consistently after
  the admin/legacy route cleanup."
- Verification found no inconsistency and needed no application changes:
  - The only generated queue link is the dashboard's
    `/join-queue?service=<id>`; `<id>` is `Service.id`, populated from
    `ApiQueueListItem.queueId` by `toService`.
  - `/join-queue` matches the `service` parameter against the same mapped id
    and joins via `/api/queues/:queueId/join`.
  - `QueueContext` leaves via the queue id carried in `QueueEntry.serviceId`,
    which `toCurrentEntry` also maps from `queueId`.
  - Sidebar and queue-status links are static routes, and every admin
    selection/mutation keys on the server `queueId`.
  - No `q67` ids or legacy-route links remain in `app/`.
- Only the READ-ONLY demo fallback (`app/lib/mockData.ts`) still uses `s1`..`s5`
  sample ids; those are isolated to the explicit offline sample and never mixed
  with live data.

## Current state

- `git status` was clean before the item.
- `npx tsc --noEmit` passes.
- Changed: `PROGRESS-LOGIC.md` and this handoff only.
- No READ-ONLY files were edited and `agent.sh` was not touched.
- No browser smoke test was run in this pass; the link paths were traced
  statically through the mappers, pages, queue context, and admin handlers.

## Blockers and READ-ONLY notes

- Admin create/edit/deactivate/serve/remove still receive `404`/`405` until the
  READ-ONLY backend item (section E) adds the missing route handlers.
- The per-queue `ownedOrgIds`/`adminQueueIds` signal is still unavailable, so
  the dashboard continues to treat every loaded active queue as manageable.

## Exact next item

- [ ] Add integration checks with the seeded demo accounts for: signed-out
  redirect, login, join, almost-ready, serve, history, notification read,
  logout, admin create/edit/serve/remove.