# Organization self-service: create an organization, create its queues, report on them

## Problem

A freshly registered account lands in a dead end. `canManage` is derived from owning an
organization or holding an admin permission, and nothing in the product creates either.
Both the Admin and Reports sidebar links are gated on `canManage`, the queue form inside
Admin is gated on an owned organization, and `GET /api/admin/reports` returns 403 when the
account has no reportable queue.

The two pages are not missing from the build. Ordinary accounts simply cannot reach them.

Every signed-in person should be able to start a queue the way they can start a Discord
server: create an organization, own it, and create queues in it. Queue admins are added by
the organization owner and are responsible for that queue. Reports can cover one queue or
aggregate one organization.

## Approach

Keep the existing Admin and Reports screens. Make both links visible to every signed-in
user. Add an always-present "Your organizations" section to Admin with a create form and
an empty state. Add organization scoping to reports.

No new top-level route is introduced in this pass. The Admin screen already owns queue
creation and queue administration; putting organization creation beside it keeps the
owner flow in one place.

## Behavior

### Organization creation

- `POST /api/organizations` accepts `{ name }`, requires a session, trims the name, and
  enforces 1–100 characters.
- Every organization is created with the caller as `owner_id` and a
  `total_capacity_limit` of 100.
- The caller's session is refreshed after creation, so `canManage` becomes true and the
  new organization appears in their owned list without a full reload.
- A person may create more than one organization.
- The organization is selected for queue creation immediately after it is created.

### Admin screen

- The Admin link is always visible to a signed-in user.
- The queue pane gains a "Your organizations" block. It lists the organizations the
  person owns and a "New organization" action. The create form asks for a name only.
- With no owned organization, the block shows the empty state "Create an organization to
  start a queue. You will be its owner and can invite queue admins." and the create form.
- Existing behavior after that is unchanged: queue creation requires an owned
  organization, and only the owner can create, edit, open, close, or delete its queues.
- An admin who only has admin permissions sees their queues but no owner controls, as
  today.

### Admin invitation

The existing owner-only "Admins for this queue" panel stays. It adds an admin by email,
requires that account to exist, and stores per-action permissions. The admin is
responsible for that queue; reports and management follow those permissions.

Pending invites for an email without an account are out of scope. The API already returns
"No account uses that email", so the owner knows to ask the person to register first.

### Reports

- The Reports link is always visible to a signed-in user.
- `GET /api/admin/reports` no longer 403s merely because the caller has nothing to report
  on. It returns an empty report for a signed-in user with no queues.
- Reports gain an organization filter beside the queue filter:
  - default: all reportable queues
  - one organization: aggregate every reportable queue in it
  - one queue: narrow to that queue
- The organization list is every organization the caller owns, plus every organization in
  which they hold a queue admin permission. A queue admin therefore reports on their own
  queue, not the whole organization.
- An organization or queue outside the caller's reportable set is 403. A missing queue or
  organization is 404.
- Choosing an organization narrows the queue choices to that organization. Changing the
  organization clears a queue choice that no longer belongs to it.
- With no reportable queues, the page explains how to start one and links to Admin.
- CSV and PDF downloads carry the same `orgId` as the screen.
- An account-level `ADMIN` continues to see every queue through the existing
  `reportableQueues` behavior.

## Data

No schema change. `organization` already has `owner_id`, `name`, `total_capacity_limit`,
and `created_at`; `queue` already resolves to an organization through `service`.

New repo primitives:

- `insertOrganization(org)` — one insert.
- `findOrganizations(orgIds)` or equivalent — names for the report filter.

New service module `organizationService.ts`:

- `createOrganization(userId, name)` — validation, id generation, insert, return model.

Reports gain:

- `orgId` on `ReportParams`.
- `organizations` on `Report` as `{ orgId, name }[]`.
- an allowed-organization helper derived from ownership plus administered queues.

## Routes and UI

| Surface | Change |
|---|---|
| `POST /api/organizations` | New. Session required; body `{ name }`; returns `created` organization. |
| `GET /api/admin/reports` | Accepts optional `orgId`; returns empty report instead of 403; returns reportable organizations. |
| `app/ui/Sidebar.tsx` | Admin and Reports links render for everyone. |
| `app/(app)/admin-dashboard/page-client.tsx` | Owned-organization block, create form, empty state, selection after create. |
| `app/(app)/reports/page-client.tsx` | Organization filter, queue options narrowed by organization, empty and forbidden states. |
| `docs/API.md` | Document the organization route and `orgId`. |

## Privacy and permissions

- Organization names are public data, already sent to every queue browser.
- Organization creation is open to every signed-in account; there is no approval step.
- Queue creation stays `requireOrgOwner`.
- Report aggregation is computed from `reportableQueues`; the model/UI never supplies a
  queue or organization the caller cannot see.

## Failure behavior

- Empty name or a name over 100 characters: 400 with a field error.
- Signed out: 401.
- Invalid or unauthorized `orgId`: 400/403 as above.
- A failed organization create keeps the form open with its message visible.
- Reports with zero queues render the empty state rather than an error.

## Tests

- Organization service: trims, rejects empty and overlong names, assigns caller as owner
  and 100 capacity, allows a second organization.
- Route: 201, 401, validation 400, and the created organization appears in the caller's
  session `organizations`.
- Reports: empty report for a user with no affiliation; owner aggregate across their
  organization's queues; queue admin limited to their queue; foreign `orgId` 403; queue
  and organization mismatch 403; CSV download includes the organization filter.
- UI smoke: a plain seeded `sam@example.com` sees Admin and Reports; creates an
  organization; creates a queue in it; adds another seeded account as queue admin; sees
  the queue and organization in reports; the added admin sees only their queue.

## Out of scope

- Pending email invitations. Reason: they need an invitation table, token, expiry,
  revocation, and a sign-in claim step. The existing added-account flow already makes an
  admin responsible for a queue. Home: the Phase 2–4 invitation plan.
- Organization edit, archive, delete, capacity editing, and an organization directory.
  Reason: creation plus queue ownership is the dead-end being removed. Home: the Phase 2–4
  organization dashboard plan.
- Moving a queue between organizations, organization-level admins, and cross-organization
  caps. Reason: each needs its own ownership rules. Home: Phase 2–4 multi-queue caps.
- The assistant's admin scope. Reason: it already reports through the same
  `reportableQueues` set and needs no new branch for organization self-service.

## Acceptance

1. A newly registered user can create an organization from Admin and then create a queue
   in it.
2. The same user can invite an existing account as an admin of that queue.
3. Reports is reachable by every signed-in user; a user with no queue sees the empty state.
4. An owner can report on one queue or aggregate the organization; an admin sees only
   their administered queue.
5. Existing owner and admin permissions are unchanged.