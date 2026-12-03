# Handoff

## Progress

- Worked the next unchecked item (section F: distinguish the account `ADMIN`
  role from per-queue `OWNER`/`ADMIN` access) and marked it `- [-]` because the
  required access signal is not exposed by the READ-ONLY API.
- Audited the dependency chain without editing application code:
  - `app/api/auth/me/route.ts` returns only `toPublicUser(requireUser(...))`, so
    the client receives the account role but no owned org ids or admin queue
    ids.
  - `app/api/queues/route.ts` returns every active queue for any signed-in
    user, and neither the queue shape nor its `GET` handler says who may manage
    each queue.
  - `getOwnedOrgIds()` / `getAdminQueueIds()` already exist in READ-ONLY
    `app/lib/server/access.ts`, but no route exposes their results.
- Recorded every role-gated call site and the exact resolution path in
  `PROGRESS-LOGIC.md`.

## Current state

- `git status` was clean before the item.
- No application source changed; only `PROGRESS-LOGIC.md` and this handoff.
- `npx tsc --noEmit` passes.
- `git diff --check` passes.
- No READ-ONLY files were edited and `agent.sh` was not touched.

## Blockers and READ-ONLY notes

- Item F (per-queue access) needs the backend signal already tracked in section
  E item 80. The client cannot infer ownership/admin rights from the current
  API: an account `ADMIN` with no queue and a per-queue `OWNER` with account
  role `USER` look identical.
- The still-unchanged call sites are Sidebar Admin visibility
  (`app/ui/Sidebar.tsx` line 160), the dashboard gate
  (`app/admin-dashboard/page.tsx` line 867), and the Profile access loader
  (`app/profile/page.tsx` line 158).
- Once `ownedOrgIds` / `adminQueueIds` (or a manageable-queues endpoint) lands,
  the Sidebar and dashboard must gate queue powers on that signal, not on
  `role === "ADMIN"`; account `ADMIN` should still reach the dashboard so the
  no-organization state can render.
- The section E admin endpoint blockers remain: create/edit/serve/remove still
  receive `404`/`405` until the missing handlers land.

## Exact next item

- [ ] Add an explicit no-organization state for admins who own none, with a
  create-organization step or an explanatory empty state.
