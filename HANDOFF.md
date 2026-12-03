# Handoff

## Progress

- Worked the next unchecked item (section E, expose owned org ids and admin
  queue ids from `/api/auth/me`) and marked it `- [-]` because it needs a
  READ-ONLY backend edit.
- Audited every dependency without changing application code:
  - `app/api/auth/me/route.ts` is a three-line READ-ONLY `GET` handler that
    only returns `toPublicUser(requireUser(request))`.
  - `getOwnedOrgIds()` and `getAdminQueueIds()` already exist in READ-ONLY
    `app/lib/server/access.ts` and wrap `repo.listOwnedOrgIds` /
    `repo.listAdminQueueIds`.
  - The editable call sites that currently use the account role as the only
    admin signal are the Sidebar Admin group, the `/admin-dashboard` gate, and
    the Profile "Account access" loader.
- Recorded a concrete implementation path in `PROGRESS-LOGIC.md` so the
  backend and the follow-up UI work do not need reverse-engineering.

## Current state

- `git status` was clean before the item.
- `npx tsc --noEmit` passes.
- `git diff --check` passes.
- Only `PROGRESS-LOGIC.md` and this handoff changed; no application code was
  edited.
- No READ-ONLY files were edited and `agent.sh` was not touched.
- The earlier section E blocked items remain `- [-]`: the admin endpoints still
  do not exist, so admin create/edit/serve/remove calls still need backend
  handlers before they can succeed end to end.

## Blockers and READ-ONLY notes

- `app/api/**`, `app/lib/**`, and the auth/validation files are READ-ONLY under
  `PROMPT.md`, so `/api/auth/me` cannot be extended in this pass.
- The missing `/api/auth/me` fields cannot be faked client-side; adding optional
  types now would change no runtime behavior.
- Intended implementation (documented in the progress log): return
  `{ ...toPublicUser(user), ownedOrgIds, adminQueueIds }` from the existing
  handler using the two existing access helpers, preferably typed as a
  dedicated `MeResponse` rather than widening `PublicUser`, which is shared by
  login/register. A dedicated `GET /api/me/manageable-queues` route is a valid
  alternative.
- After the backend field exists, update `SessionUser`, the Sidebar Admin
  visibility, the `/admin-dashboard` gate, and the Profile managed-queue loader
  to accept per-queue access. Do not treat the account-level `ADMIN` role as
  proof of queue ownership.

## Exact next item

- [ ] Confirm the demo/admin accounts (`owner@example.com`, `admin@example.com`, and seeded `ADMIN` users) can actually manage the seeded orgs/queues.
