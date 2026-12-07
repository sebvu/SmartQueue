# QueueSmart A3 API reference (read this before writing a route)

Decisions below are final for A3 so everyone builds against the same rules. Change a value in `app/lib/server/config.ts`, not inside a module.

## 1. Response and error format

Every endpoint returns JSON in one of two shapes.

```json
{ "data": { "...": "..." } }
```
```json
{ "error": { "code": "VALIDATION_ERROR", "message": "Some fields are invalid.", "fields": { "name": "Name is required." } } }
```

`fields` appears only on validation errors. The front end shows `message`, and shows `fields[x]` under input `x`.

| Status | code | When |
|---|---|---|
| 200 / 201 | none | success / created |
| 400 | `VALIDATION_ERROR`, `INVALID_JSON` | bad body |
| 401 | `UNAUTHENTICATED` | not logged in (also wrong email or password) |
| 403 | `FORBIDDEN` | logged in but not allowed |
| 404 | `NOT_FOUND` | thing does not exist |
| 409 | `CONFLICT` | state does not allow it (queue full, already in queue, queue closed) |
| 500 | `INTERNAL_ERROR` | unexpected |

## 2. What "logged in" means

A request is logged in if it carries a valid session token, either in the `sq_session` cookie (browser, set by login/register) or an `Authorization: Bearer <token>` header (tests, tools). Tokens live in the in-memory store and last 1 day. Call `requireUser(request)` to get the user or throw 401. Never send a `User` to the client; use `toPublicUser()`.

Roles are derived, not stored: **OWNER** owns the queue's organization, **ADMIN** has an `adminPermissions` row for that queue, everyone else is **USER**. Use `requireQueueAdmin(request, queueId)` or `requireOrgOwner(request, orgId)`.

Demo login for every seeded GENERAL user: password `password123` (for example `sam@example.com`).

## 3. Thresholds (config.ts)

| Rule | Value |
|---|---|
| Names (person, queue, org) | 1 to 100 characters |
| Description | up to 500 |
| Email | valid format, up to 255 |
| Password | 8 to 128 characters |
| Expected duration | 1 to 480 minutes, whole number |
| Max capacity | 1 to 10000, whole number |
| Almost ready | position 2 or lower |
| Session length | 1 day |

Position is 1-based among `WAITING` entries, ordered by highest role `priorityWeight`, then earliest `joinedAt`. Estimated wait = (people ahead + 1 if someone is SERVING) x queue expected duration. Capacity counts entries in WAITING, FIRST_IN_LINE, or SERVING.

## 4. Endpoint list

`A` = admin/owner of that queue, `O` = org owner, `U` = any logged-in user, `-` = public.

| Method and path | Who | Purpose |
|---|---|---|
| GET `/api/health` | - | example, already built |
| POST `/api/auth/register` | - | name, email, password; logs in |
| POST `/api/auth/login` | - | email, password; sets cookie |
| POST `/api/auth/logout` | U | clears session |
| GET `/api/auth/me` | U | current user and their role summary |
| POST `/api/organizations` | U | create an organization the caller owns |
| GET `/api/queues` | U | active queues, with `isOpen`, current size |
| GET `/api/queues/:queueId` | U | one queue, with the caller's position if in it |
| POST `/api/addQueue` | O | create a queue in an owned organization |
| PATCH `/api/queues/:queueId` | A | edit fields, open/close, deactivate (`isActive`) |
| GET `/api/queues/:queueId/entries` | A | full line with positions, plus SERVING person |
| POST `/api/queues/:queueId/serve-next` | A | finish SERVING person, promote next WAITING to SERVING |
| DELETE `/api/queues/:queueId/entries/:entryId` | A | remove a user (status REMOVED) |
| POST `/api/queues/:queueId/join` | U | join (409 if closed, inactive, full, or already in) |
| POST `/api/queues/:queueId/leave` | U | leave (status CANCELLED) |
| GET `/api/me/entries` | U | my current entries with position and wait estimate |
| GET `/api/me/history` | U | my COMPLETED, CANCELLED, REMOVED entries |
| GET `/api/me/notifications` | U | my notifications, newest first |
| PATCH `/api/me/notifications/:id` | U | mark read (`{ "isRead": true }`) |
| POST `/api/me/notifications/read-all` | U | mark all read |

## 5. Module split

| Owner | Files | Endpoints |
|---|---|---|
| Jester | `app/lib/server/authService.ts`, `app/api/auth/*` | register, login, logout, me |
| Vanessa | `queueAdminService.ts`, `app/api/queues` (POST, PATCH, entries, serve-next, remove) | admin side |
| Karam | `queueUserService.ts`, join, leave, GET queues, GET queue | user side of the line, wait time, ordering |
| Emokhare | `notificationService.ts`, `app/api/me/*` | entries, history, notifications, and A2 front-end wiring |

## 6. How to write a route

Keep the route thin and put the logic in a plain function in `app/lib/server/` so it can be unit tested.

```ts
// app/api/queues/[queueId]/join/route.ts
import { handle, created } from "@/app/lib/server/http";
import { requireUser } from "@/app/lib/server/auth";
import { joinQueue } from "@/app/lib/server/queueUserService";

export const POST = handle(async (request: Request, ctx: { params: Promise<{ queueId: string }> }) => {
  const user = requireUser(request);
  const { queueId } = await ctx.params; // Next 15+: params is a Promise
  return created(joinQueue(user.userId, queueId));
});
```

Validate bodies with `parseBody(await readJson(request), rules)` (see `validation.ts`). Throw `new ApiError(status, code, message)` for any failure.

## 7. How to write a test

Put `yourModule.test.ts` beside the module. Call `resetStore()` in `beforeEach`. Run `npm test`, or `npm run coverage` (goal: 70 to 80% or higher for your files). Example: `app/lib/server/foundation.test.ts`.

## 8. Shared building blocks

`types.ts`, `mockData.ts`, `store.ts` (`getStore`, `resetStore`, `generateId`), `http.ts`, `validation.ts`, `auth.ts`, `access.ts`, `password.ts`, `queueLogic.ts` (`getWaitingOrder`, `getPosition`, `isAlmostReady`, `estimateWaitMinutes`, `countActiveEntries`), `config.ts`.

## 9. /api/me endpoints (built)

All need login (401 otherwise). Files: `notificationService.ts`, `myEntriesService.ts`, `app/api/me/*`, tests in `myModules.test.ts`.

| Method and path | Returns in `data` |
|---|---|
| GET `/api/me/entries` | array of `{ entry, queue, position, almostReady, estimatedWaitMinutes }`. `position` is null when the person is SERVING. |
| GET `/api/me/history` | array of `{ entry, queue, outcome }`, outcome is `served`, `left`, or `removed`, latest first |
| GET `/api/me/notifications` | array of notifications, newest first |
| PATCH `/api/me/notifications/:id` | body `{ "isRead": true }`, returns the updated notification. 404 if it is not yours. |
| POST `/api/me/notifications/read-all` | `{ updated: <count> }` |

For other modules: call `addNotification(userId, entryId, type, message)` from `notificationService.ts` when something happens to a user (joined, almost ready, served, removed).

## 10. Queue assistant (signed-in users)

The assistant answers from a server-built snapshot and can run a closed set of actions. Errors use the envelope in §1; action failures are normally folded into a 200 reply as a notice. See `docs/ASSISTANT.md` for the flow, context, and UI.

`POST /api/me/queue-assistant`

Requires login (401 otherwise). `kind` defaults to `ask`. `screen` is required and must be one of `dashboard`, `join`, `status`, `notifications`, `history`, `profile`, `reports`, `admin`, `join_link`, `other`. `queueId` is optional (max 50) and only highlights a queue for the snapshot.

An ask body:

```json
{
  "kind": "ask",
  "message": "How long is my wait?",
  "screen": "status",
  "queueId": "q6",
  "history": [
    { "role": "user", "text": "am I in a queue?" },
    { "role": "assistant", "text": "You are second in line at Equipment Checkout." }
  ]
}
```

`message` is 1 to 500 characters. `history` is optional. At most 8 turns; each `role` is `user` or `assistant`; each `text` is 1 to 500 characters.

An action body sends a shape from this closed union in `action` instead of `message`:

| `action.type` | Required fields |
|---|---|
| `join`, `leave` | `queueId` |
| `approve`, `decline` | `queueId`, `entryId` |
| `restore` | `queueId`, `entryId`, `personName` (max 100) |
| `go` | `screen` |
| `download_report` | `report` (`summary`, `queues`, `users`, `history`), `format` (`csv`, `pdf`) |
| `mark_read_all`, `refresh` | none |

Action bodies do not use `history`. Unknown extra action fields are ignored. `personName` is only needed for `restore`.

Success is 200 `{ data }`, with `Cache-Control: private, no-store`:

```json
{
  "data": {
    "reply": "You are second in line at Equipment Checkout.",
    "blocks": [{ "kind": "status", "entries": [] }],
    "actions": [],
    "suggestions": ["Leave my queue"],
    "source": "ai",
    "screen": "status"
  }
}
```

`source` is `ai`, `basic` (fallback, including a missing/failed key), or `action`. `blocks` can be `status`, `queues`, `notifications`, `history`, `approvals`, `reports`, `profile`, or `notice` with `tone` `success`, `error`, or `info`. `actions` are full actions plus `label` and `tone` (`primary`, `ghost`, `danger`), ready to post back. A no-op, stale, or unauthorized action still answers 200, with an error notice in `blocks`.

| Status | Code | When |
|---|---|---|
| 400 | `VALIDATION_ERROR` | bad or missing field; `error.fields` names it, including `action.*` and `history.*` |
| 400 | `INVALID_JSON` | body is not JSON |
| 401 | `UNAUTHENTICATED` | no session |
| 403 | `FORBIDDEN` | reserved for a permission guard that rejects before the action layer turns the failure into a notice |
| 429 | `RATE_LIMITED` | more than 6 turns in a minute or 150 in a day for that user |
| 500 | `INTERNAL_ERROR` | unexpected crash; Gemini failures fall back instead |

`POST /api/me/queue-assistant/feedback`

Requires login. Stores one thumbs result for manual review; there is no read endpoint.

| Field | Rule |
|---|---|
| `question` | 1 to 500 characters |
| `answer` | the assistant reply text, 1 to 1200 characters |
| `helpful` | boolean, required |
| `screen` | one of the screen ids above |

Success is 201 `{ "data": { "saved": true } }`. Errors: 400 `VALIDATION_ERROR` with `error.fields`, 401 `UNAUTHENTICATED`, 500.

## 11. Temporary login (so /api/me can be tried in the browser)

`POST /api/auth/login` with `{ "email": "sam@example.com", "password": "password123" }` sets the session cookie. `POST /api/auth/logout` clears it. `GET /api/auth/me` returns the current user. These are in `tempAuthService.ts` and `app/api/auth/*`. Jester's real auth can replace them (same paths and same response shape).

To try it in the browser, open the app, open DevTools console, and run:
`fetch("/api/auth/login",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({email:"sam@example.com",password:"password123"})}).then(r=>r.json()).then(console.log)`
Then visit `/api/me/entries`, `/api/me/history`, and `/api/me/notifications`.

## 12. Queues for users (list, details, join, leave)

All need login. Files: `queueUserService.ts`, `app/api/queues/*`, tests in `queueUser.test.ts`. These replace the older `/api/userQueue` route, which wrote to `mockData.ts` directly and trusted a userId from the body.

| Method and path | What it does |
|---|---|
| GET `/api/queues` | active queues with `queueLength`, `estimatedWaitMinutes` (for someone joining now), `isFull`. Closed queues are listed with `isOpen: false`. Deactivated queues are hidden. |
| GET `/api/queues/:queueId` | one queue plus `myEntry` (the caller's entry with position, or null) |
| POST `/api/queues/:queueId/join` | 201 with the new entry. 409 `QUEUE_CLOSED`, `ALREADY_IN_QUEUE`, or `QUEUE_FULL`. 404 if missing or deactivated. New entries have no roles (only staff assign roles). Creates two notifications. |
| POST `/api/queues/:queueId/leave` | sets the entry to CANCELLED. 404 if not in it. 409 if being served. Creates a notification. |

Admin actions (create, edit, open/close, serve next, remove) should go in new files such as `app/api/queues/[queueId]/serve-next/route.ts`. Put a POST for creating queues in `app/api/queues/route.ts` next to the GET.

## 13. Register (and how the forms call the auth API)

`POST /api/auth/register` with `{ "username", "email", "password" }`. Username 3 to 100 characters, valid email, password 8 to 128 characters. Returns 201 with the new user (no password) and sets the session cookie, so the person is signed in. Errors: 400 `VALIDATION_ERROR` (with `error.fields` naming each bad field), 409 `EMAIL_TAKEN` (with `error.fields.email`).

`POST /api/auth/login` with `{ "email", "password" }` returns the user and sets the cookie, or 401 "Incorrect email or password."

Example for a form (works for both, change the path and body):
```ts
const res = await fetch("/api/auth/register", {
  method: "POST",
  headers: { "content-type": "application/json" },
  body: JSON.stringify({ username, email, password }),
});
const json = await res.json();
if (res.ok) { /* json.data is the user; go to /user-dashboard */ }
else { /* json.error.message, and json.error.fields.email / .username / .password for each input */ }
```
`/api/userAuth` stores plain-text passwords and does not keep the person signed in, so the forms should not use it.


## 14. Profile (A4)

`GET /api/me/profile` returns `{ data: { userId, fullName, email, phone, preferences } }` for the signed-in user.

`PATCH /api/me/profile` changes any of `fullName` (1 to 100 characters), `phone` (up to 30), and `preferences`
(a JSON object up to 1000 characters, or `null`). Bad values give a 400 `VALIDATION_ERROR` with a message per field.

Account objects from `/api/auth/*` now include `role` (`USER` or `ADMIN`), and queue objects include `serviceId`.

## 15. Reports (any signed-in account)

`GET /api/admin/reports`

Who can use it: any signed-in account. You only see data for queues of organizations you own or that you
administer. An owner sees every queue in their organization; a queue admin sees only the queues they administer,
not the whole organization. An account with neither gets a 200 and an empty report.

Query parameters (all optional):

| Name | Values | Meaning |
|---|---|---|
| type | summary (default), queues, users, history | Which report |
| from, to | YYYY-MM-DD | Only visits that joined on or between these dates |
| orgId | an organization id | Only this organization (must be one you own or administer) |
| queueId | a queue id | Only this queue (must be one you can see) |
| format | json (default), csv, pdf | csv and pdf download a file |

JSON answer: `{ data: { type, title, description, generatedAt, filters: { from, to, orgId, queueId }, columns, rows, queues, organizations: [{ orgId, name }] } }`.
`queues` and `organizations` list what you may filter by. A response scoped with `orgId` collapses `organizations` to the selected organization only.
CSV answer: a file named `queuesmart-<type>-<date>.csv` (opens in Excel; dangerous cells such as `=1+1` are neutralized).
PDF answer: a file named `queuesmart-<type>-<date>.pdf` (landscape pages with the same columns and rows, built with pdf-lib in `pdf.ts`).

Errors use the usual shape: 400 VALIDATION_ERROR (bad type, bad date, from after to, bad format), 403 FORBIDDEN
(including a foreign organization or a queue outside the selected organization), 404 NOT_FOUND (unknown queue or organization).

The page for this is `/reports`.

## 16. Queue admins and their permissions (owners only)

The owner of an organization chooses who helps run each queue and what each helper may do.
The panel for this is in the admin dashboard: open a queue with Manage queue and scroll to "Admins for this queue".

| Method and path | Body | What it does |
|---|---|---|
| GET `/api/queues/:queueId/admins` | | Lists the queue's admins: `{ userId, name, email, canServeEntries, canRemoveEntries }` |
| POST `/api/queues/:queueId/admins` | `{ email, canServeEntries?, canRemoveEntries? }` | Makes that account an admin of the queue (both default to true) |
| PATCH `/api/queues/:queueId/admins/:userId` | `{ canServeEntries?, canRemoveEntries? }` | Changes what the admin may do |
| DELETE `/api/queues/:queueId/admins/:userId` | | Stops them being an admin of the queue |

Errors: 401 not logged in, 403 not the owner of that organization, 404 unknown queue, email or admin,
409 already an admin, 400 bad input (including adding the owner).

The checks: `PATCH /api/serveUser` needs `canServeEntries` and `PATCH /api/removeUser` needs `canRemoveEntries`
(see `requireLinePermission` in access.ts). The owner can always do both. Reports are open to any signed-in account,
scoped to the organizations it owns and the queues it administers; an account with neither gets an empty report.

## 17. Join links and QR codes (owners and queue admins)

Staff share a link (or its QR code) that joins one queue. The panel is in the admin dashboard: Manage queue, then "Join links and QR codes".

| Method and path | Who | What it does |
|---|---|---|
| GET `/api/queues/:queueId/links` | owner or queue admin | Lists the queue's links with `status` (ACTIVE, EXPIRED, USED_UP, REVOKED) |
| POST `/api/queues/:queueId/links` | owner or queue admin | `{ maxUses?, expiresInHours? }` makes a link; leave a limit out for no limit |
| DELETE `/api/queues/:queueId/links/:linkId` | owner or queue admin | Turns the link off (it stays listed as REVOKED) |
| GET `/api/join-links/:token` | any logged-in person | Which queue the link joins and whether it still works |
| POST `/api/join-links/:token` | any logged-in person | Joins that queue through the link |

A use is counted only when someone actually joins, so a failed join (queue closed or full, already in it) does not use up the link.
A stopped link answers 410 with code LINK_EXPIRED, LINK_USED_UP or LINK_REVOKED.

The shared address is `/join/:token`. Logged-out people are sent to sign in and brought back; logged-in people see the
join screen at `/join-link/:token`. QR codes are drawn in the browser with the `qrcode` package.

## 18. Deleting and editing a queue (owner only)

- DELETE `/api/queues/:queueId` removes the queue for good. Its visits, admins and join links go with it (so they also leave
  the reports). The dashboard asks for confirmation and suggests Deactivate instead.
- The dashboard's "Edit details" form uses the existing PATCH `/api/editQueue` for name, description, expected duration,
  capacity and priority level. The create form now also asks for the priority level and the organization.

## 19. Approval and priority roles (staff of a queue)

**Approval.** A queue can require approval (`requiresApproval`, set in the dashboard's Edit details, or through PATCH `/api/editQueue`).
People who join such a queue get the status PENDING_APPROVAL and no place in line until staff decide.

- POST `/api/queues/:queueId/entries/:entryId/approval` with `{ approve: true | false }`. Approving gives them a place in line
  (they keep their original join time); declining marks the visit REMOVED. Both notify the person. 409 if already handled.
- `/api/queueEntries` now also returns `pending`, and its `waiting` list is in serving order.

**Priority roles.** A role is a kind of person (for example "Has Appointment", weight 8). Higher weight is served sooner;
people with the same weight keep their place by join time.

| Method and path | Body | What it does |
|---|---|---|
| GET `/api/queues/:queueId/roles` | | The queue's roles, highest weight first (any staff of the queue) |
| POST `/api/queues/:queueId/roles` | `{ name, priorityWeight }` | Adds a role (weight 0 to 100) |
| PATCH `/api/queues/:queueId/roles/:roleId` | `{ name?, priorityWeight? }` | Changes a role; the line re-orders |
| DELETE `/api/queues/:queueId/roles/:roleId` | | Removes a role from the queue and from everyone who had it |
| PUT `/api/queues/:queueId/entries/:entryId/roles` | `{ roleIds: [] }` | Sets a waiting person's roles (empty for none); notifies them if their position changes |

**Who may do what.** The owner can always do all of this. An admin of the queue needs the matching permission, which the
owner sets in the Admins panel: approve people (`canApproveEntries`), set priorities (`canAssignRoles`) and manage roles
(`canCreateRoles`, which always comes with `canAssignRoles`).

## 20. Organizations (any signed-in user)

`POST /api/organizations` with `{ "name" }` creates an organization owned by the caller and returns 201 with it.
Any signed-in account may create one; the name is 1 to 100 characters. Errors: 400 VALIDATION_ERROR (blank or
long name), 401 not signed in.

The owner is the only account that may create queues in the organization (through `POST /api/addQueue`, which
needs its `orgId`) and the only one that may appoint queue admins. Other people work in it by being made a queue
admin. Use `GET /api/auth/session` to read the caller's `organizations` entries and their role in each.

## Deleting organizations and queues (kept in the database)

Nothing is ever erased. Deleting only marks the row with a `deleted_at` date, and the app then treats it as gone:
it no longer appears in the dashboard, the session's organization list, Join queue, join links, the queue assistant,
people's History, or Reports.

| Method and path | Who | What it does |
|---|---|---|
| DELETE `/api/organizations/:orgId` | the organization's owner | Marks the organization and all its queues deleted |
| DELETE `/api/queues/:queueId` | the owner of its organization | Marks the queue deleted |

When a queue is deleted (on its own or with its organization), it is set inactive, everyone still in it is taken out
of line (status REMOVED) and notified, and its join links stop working. A second delete answers 404.

In the admin dashboard, the organizations under "Your organizations" filter the Queue list (with "All organizations"),
preselect the organization for Create queue, and show a Delete organization button for organizations you own.
