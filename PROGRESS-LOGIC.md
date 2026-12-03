- [x] Sidebar admin link is shown to everyone; role-based visibility needs a product decision and auth-aware logic. Resolved by the new session provider and role-based Sidebar filtering (see A).

# SmartQueue logic backlog

Derived from `PROMPT.md`, `PROGRESS.md`, `docs/API.md`, and `docs/DATABASE.md`. The restyle is treated as done; these are the product/logic gaps the styled UI now exposes. Work top to bottom so later items can rely on a session model.

## Boundaries

- Allowed now: UI components/pages under `app/ui/**` and `app/<route>/**` that the restyle already owned, plus new non-route client modules.
- READ-ONLY under `PROMPT.md`: `app/lib/**`, `app/api/**`, registration `authApi.ts` / `authValidation.ts` / `validation.ts`, `*.test.ts`, `docs/*.md`, `docs/schema.sql`.
- Backend items below are marked **(backend, READ-ONLY)**. New API route files still count as backend; get explicit approval before editing them.
- Do not change the completed visual system while doing this: reuse `page`, `card`, `button`, `form-field`, `badge`, `empty-state`, BEM, and tokens.
- Each item should end with `npx tsc --noEmit`, an eslint pass on touched files, a manual logged-in/logged-out check, and its own commit.

## A. Session and auth foundation

- [x] Add a client session store/provider (new file, e.g. `app/ui/SessionProvider.tsx`) that calls `GET /api/auth/me`, exposes `{ user, role, loading, refresh, logout }`, and never stores the session token in JS.
- [x] Wrap the providers in `layout.tsx` with the session provider, preserving the current provider order and the `AppShell`/`Toast` placement.
- [x] Add a route guard in `AppShell`: public routes stay `/` and `/registration`; every other route redirects unauthenticated users to `/registration` and waits (skeleton/loading) instead of flashing content.
- [x] Add the inverse guard on `/registration` and the public landing: authenticated users go to `/user-dashboard` (or the decided landing target).
- [x] Add logout UI (header account menu or Profile) that calls `POST /api/auth/logout`, clears session/queue/notification state, and redirects to `/registration`.
- [x] Treat any `401` during normal fetches as an expired session: clear client state and redirect once, instead of leaving stale "not in a queue" screens.
- [x] Refresh session, queue, and notification state after login/register/logout so data never carries over between accounts.
- [x] Show the signed-in name and role in `UserHeader`; add an account menu with Profile, Settings, and Log out.
- [x] Decide admin visibility: show the Sidebar Admin group only for `role === "ADMIN"` or users owning/administering at least one queue. Hide the rest of Account/Admin when signed out. **(This resolves the first item.)** Note: `/api/auth/me` only returns the account role, so per-queue owner/admin users currently need `role === "ADMIN"`; expanding `/api/auth/me` is tracked in item A (backend, READ-ONLY).
- [x] Gate `/admin-dashboard` client-side to admins; show a clear "no admin access" state for ordinary users instead of a broken queue list. Implemented with `useSession().role`; the legacy queue fetch is skipped for non-admins, and a signed-out/loading variant is included defensively.
- [x] Keep the public shell free of account/admin nav until a session exists. Verified: `AppShell` renders public routes in the headerless/sidebarless `app-shell--public` branch, and `Sidebar` additionally filters Account/Admin until a user exists.
- [x] Persist the sidebar open/closed preference (the current state resets on every reload). Stored under `localStorage["smartqueue:sidebar-open"]`; `AppShell` lazily restores it client-side and writes changes back, falling back to open when storage is unavailable.

## B. Landing and registration flow

- [x] Decide the root route: either make `/` redirect to `/home` or turn it into the real landing page; remove the "empty page on purpose" copy. Decision: `/` server-redirects to `/home`, and `/home` is now the public landing route. The placeholder copy in `app/page.tsx` is gone; its `page.module.css` remains unused but harmless.
- [x] Make the `/home` "Sign Up" button a real link/action: `/registration` when signed out, `/user-dashboard` when signed in. The CTA is now a `next/link` whose target and label follow `useSession().user`; the signed-in state reads "Open dashboard".
- [x] Point successful login and registration at `/user-dashboard`, not the `/home` placeholder. Both forms now `router.push("/user-dashboard")` after `refresh()`; the `/home` link stays only as the public landing route.
- [x] Show a "already signed in" shortcut on `/registration` rather than rendering the forms again. `/registration` now renders a signed-in card with the account name and a "Continue to dashboard" action (plus a log-out-and-switch-account action); `AppShell` keeps that route mounted instead of redirecting authenticated visitors away.
- [x] Keep validation behavior unchanged, but verify the server's field-error mapping still renders after the session redirect guard lands. Verified by trace: `AppShell` keeps `/registration` mounted for signed-out visitors (`isGuarding` only follows `loading` once `isRegistration` is set), a failed submit never calls `refresh()` so `SessionBoundary` does not remount the form, and `postJson`/`mapFieldErrors` still put the server's `email`/`password` (login) and `username`/`email`/`password` (register) errors under the matching inputs; only unmapped fields fall back to the general message. No code change was needed and validation behavior is unchanged.
- [x] Ensure `/registration` clears stale mode/error state when switching login/register after a failed submit. Each form now uses a mode `key`, so a toggle remounts it and drops stale field values, touched flags, and local/server errors; signing out of the "already signed in" shortcut also resets the mode to login.

## C. User queue flows

- [x] Replace the hard-coded `mockQueueEntry` / `mockServices` in `app/user-dashboard/page.tsx` with `/api/me/entries` plus `/api/queues`; keep sample data only as an explicit offline/demo fallback. Done: both endpoints load in parallel, the page has loading placeholders, and the sample data appears only behind a visible "Live data could not be loaded" notice.
- [x] Resolve the dashboard's current service name from the real queue data instead of `mockServices.find(...)`, which will not match server queue ids. Verified: `toService` keeps each server `queueId` and `toCurrentEntry` keeps `entry.queueId`, so the queue-list lookup matches. The name now resolves from the loaded queue list by id, then the entry's own queue summary (which still names deactivated queues that `/api/queues` hides), then neutral "Your queue" copy; `mockServices` is only used in the explicit demo fallback.
- [x] Add loading, error, and retry states to the dashboard; distinguish "not signed in", "not in a queue", and "request failed". Done: the dashboard uses `apiRequest` so it can read the status instead of collapsing every failure to `null`. A `401` renders a signed-out card with a sign-in link; other/mixed failures render an alert banner with the server/network message and a "Try again" retry, while keeping sample data behind the explicit notice; success with no entry keeps the "not in a queue" empty state. Loading now uses reduced-motion-aware skeletons with live-region labels.
- [x] Replace the `mockHistory` seed in `/history` with a loading/error/empty flow; the current mock makes the real empty state unreachable. Done: `/history` starts empty, loads `/api/me/history` through `apiRequest`, and has distinct loading skeleton, signed-out `401`, server/network error with retry, and real empty states. The sample seed is gone, so an account with no visits now reaches the empty state.
- [x] Replace `mockNotifications` seeding in `NotificationContext` with a real initial fetch, loading/error state, and a refresh path; clear notifications on logout. Done with a new `app/ui/NotificationProvider.tsx` (the READ-ONLY `app/lib/NotificationContext.tsx` stays untouched) and migrated imports. It starts empty, waits for the session check, and has distinct `loading | ready | signed-out | error` states plus a manual `refresh()`. The provider is keyed by session identity and clears notifications/toasts on logout. The Notifications page and dashboard panel show skeletons, signed-out, error-with-retry, and real empty states.
- [x] Add polling or visibility/focus refresh for notifications and `QueueContext` so position and "almost ready" updates appear without a manual reload. Done with a shared `app/ui/useLiveRefresh.ts` hook (20s interval, hidden tabs skipped, focus + visibility coalesced, overlapping runs skipped). `NotificationProvider` polls only signed-in users and keeps the current list instead of flashing skeletons; `/queue-status` refreshes `refreshQueue` on the same cadence and keeps its card visible with a "Refreshing..." status. `QueueContext` itself stays untouched (READ-ONLY).
- [x] Rework `QueueContext` so `401` and "not in any queue" are different states; the current single `error` string cannot tell them apart. Done without editing READ-ONLY `app/lib/QueueContext.tsx`: a new `app/ui/useQueueState.ts` hook combines the queue store with `useSession()` and derives `loading | signed-out | not-in-queue | error | in-queue`, with the entry and service name attached only to `in-queue`. `/queue-status` and `/join-queue` consume it, so a 401 renders a sign-in state, a real failure renders an error with retry, and a successful empty response renders the genuine "not in a queue" state. Background refreshes keep an existing entry visible (`refreshing`).
- [x] Re-fetch the entry after `joinQueue`/`leaveQueue` and after `serve-next` notifications, rather than trusting only the mutation response. Done without editing READ-ONLY `app/lib/QueueContext.tsx`: `useQueueState` now wraps both mutations and calls `refreshQueue()` after them (join only when it succeeded, leave always so a failed leave and server-side changes are reconciled). It also watches `NotificationProvider` for a new `status_change` notification, which is what a `serve-next` produces, and refreshes immediately instead of waiting for the 20s poll. Both `/join-queue` and `/queue-status` consume the wrapped actions.
- [x] Handle the `SERVING`/completed transition: `/api/me/entries` excludes `COMPLETED`, so a served user currently drops straight to "not in a queue"; decide whether to show a served confirmation and for how long. Done: `/queue-status` now shows a "Served" confirmation for 5 minutes (until dismissed or the window ends) when an entry disappears and `/api/me/history` confirms that exact entry ended as `served`; a recent served visit is also restored after a reload. A manual leave or removal still falls through to "not in a queue".
- [x] In `/join-queue`, honor the `?service=<id>` query parameter that the dashboard already generates. Done: the page reads the parameter through `useSearchParams` (wrapped in `Suspense` for the static build), preselects the matching service after `/api/queues` loads, and shows a clear notice when the linked service is no longer available. A closed match is still preselected so the user sees its details and the disabled join action; the user can still choose a different service manually.
- [x] Add an unauthenticated state to `/join-queue` and `/queue-status` (the guards should normally catch it, but direct API failures still need a message and retry). Both pages already had a signed-out card from `useQueueState`; they now show an explanatory message plus a "Try again" action that re-checks the session (`refresh()`) and reloads the affected data (services/entry). `/join-queue` also disables Join while signed out and gained a retry on a services load failure, so a direct API failure never leaves a dead end.
- [x] Disable joining when a user is already in any queue and explain where to leave it; today this is enforced mostly by server `409`s. Done: `/join-queue` blocks the action and the `handleJoin` guard while an entry exists *and* while the entry is still loading, so the initial fetch cannot race a `409`. The button explains the block ("Already in a queue" / "Checking your queue...") and the in-queue notice names the queue, offers Leave Queue, and links to `/queue-status` as the place to leave. The dashboard's open-services list now also explains that the current queue must be left first and links to the status page. No READ-ONLY changes.
- [-] Audit the legacy `/api/userQueue`, `/api/serveUser`, and `/api/editQueue` callers and migrate remaining screens to `/api/queues/*`. Audit done: the only screen caller is `app/admin-dashboard/page.tsx` (`addUser`, `serviceNextUser`, `updateQueueStatus`); `app/lib/server/*.test.ts` also import the legacy route handlers but are READ-ONLY. Migrated `addUser` to session-backed `POST /api/queues/:queueId/join` (no body, only updates the local list on success, labels the row with the signed-in name). Blocked for the other two: `/api/queues` has no `PATCH /:queueId` or `POST /:queueId/serve-next` handler yet, so `updateQueueStatus` and `serviceNextUser` still call the working legacy routes. Both replacements are already specified in section E's backend item.

## D. Profile and preferences

- [x] Move the profile `fetch("api/me/profile")` out of the render body into an effect (or a hook) so it does not fire on every render. The request now runs once from a `useEffect` with a cancellation flag so late responses cannot set state after unmount.
- [x] Use `/api/me/profile` with a same-origin absolute path (`/api/me/profile`), which also removes the static-build `Invalid URL` warning. Done: the Profile fetch now targets `/api/me/profile`.
- [x] Add loading, error, and `401` states to the Profile page. Done: the page now uses `apiRequest` and tracks `loading | ready | signed-out | error`. Loading shows a reduced-motion-aware skeleton, a `401` shows a signed-out card with a sign-in link, and a real failure shows the server/network message with a "Try again" retry. The profile card keeps a "Not set" fallback for a missing name.
- [x] Add an edit form for `fullName`, `phone`, and `preferences` using `PATCH /api/me/profile`; show per-field validation and a saved confirmation. Done: the Profile page has an edit card with labelled fields, client validation mirroring the route limits (100/30/1000), server `error.fields` mapping, an `aria-invalid`/`aria-describedby` error per field, a disabled "Saving..." state, and a live "Profile saved." confirmation. The details card now includes phone and preferences, and the form refreshes from the PATCH response. Note: the READ-ONLY route's `parseBody` treats `null`/`""` as missing, so blanking a field keeps its old value (blank fields are omitted); the UI says so. No READ-ONLY changes.
- [x] Keep email display read-only unless an email-change endpoint is added; label it as such. Done: the details row now pairs the email with a "Read-only" badge, and the edit card includes a read-only email input (with a hint) that mirrors the loaded account instead of pretending it is editable. No email-change endpoint exists (`PATCH /api/me/profile` only accepts `fullName`, `phone`, and `preferences`), so no READ-ONLY change was needed.
- [ ] Show account role and, for admins, the queues/orgs they can manage.
- [ ] Add the logout action and link to Settings from Profile.

## E. Admin dashboard

- [ ] Replace the local `User` / `QueueOld` / `queueTest` classes with the shared server types and a typed front-end queue shape.
- [ ] Load queues from `/api/queues` instead of legacy `../api/getQueues`, and map `queueId`/`queueLength`/`isOpen` correctly.
- [ ] Remove hard-coded ids: queue ids must come from the server (not `q67${id}`), the org from the owner's organization (not `o0`), and test users from real account ids (not `u67`).
- [ ] Replace local-only queue creation with `POST /api/queues` plus `orgId`, `name`, `description`, `expectedDurationMinutes`, `priorityLevel`, `maxCapacity`; handle `400`/`403` and refresh.
- [ ] Replace the local-only open/close toggle with `PATCH /api/queues/:queueId` `{ isOpen }`, roll back the UI on failure, and refresh.
- [ ] Wire the unused `deleteQueue` to `PATCH /api/queues/:queueId` `{ isActive: false }`, with confirmation and a deactivated/empty follow-up state.
- [ ] Add queue editing (name, description, duration, priority, capacity) through `PATCH /api/queues/:queueId`.
- [ ] Load the waiting list and current-serving person from `GET /api/queues/:queueId/entries`; replace the local `users` array.
- [ ] Wire "Service Next User" to `POST /api/queues/:queueId/serve-next` and refresh the entries list.
- [ ] Wire per-user "Remove" to `DELETE /api/queues/:queueId/entries/:entryId` and refresh.
- [ ] Add loading, empty, error, and permission states to the admin list/panel/manage views.
- [ ] Select an org when an owner controls more than one; use the queue's org for create calls.
- [ ] **(backend, READ-ONLY)** Implement the missing admin endpoints: `POST /api/queues`, `PATCH /api/queues/:queueId`, `GET /api/queues/:queueId/entries`, `POST /api/queues/:queueId/serve-next`, `DELETE /api/queues/:queueId/entries/:entryId`, all using `requireOrgOwner` / `requireQueueAdmin`, `parseBody`, and the service layer.
- [ ] **(backend, READ-ONLY)** Expose the caller's owned org ids and admin queue ids (or a dedicated "manageable queues" endpoint) from `/api/auth/me`; today only the account-level `role` is returned.

## F. Roles, organizations, and admin correctness

- [ ] Confirm the demo/admin accounts (`owner@example.com`, `admin@example.com`, and seeded `ADMIN` users) can actually manage the seeded orgs/queues.
- [ ] Distinguish account `role === "ADMIN"` from per-queue `OWNER`/`ADMIN` access; the Sidebar and guard should not grant queue powers from the account role alone.
- [ ] Add an explicit no-organization state for admins who own none, with a create-organization step or an explanatory empty state.
- [ ] Add a "no manageable queues" state and a link to create one where allowed.
- [ ] Audit every admin mutation for optimistic UI and failure rollback (open/close, create, edit, deactivate, serve, remove).
- [ ] Surface `403` and `409` messages verbatim instead of a generic failure.

## G. Cross-cutting correctness

- [ ] Make `apiGet`/`apiSend` callers handle real failures; `apiGet` currently collapses `401`, `404`, `500`, and network errors into `null`.
- [ ] Add error rollback to notification read/read-all mutations; they update optimistically and ignore the response today.
- [ ] Add a single source of queue status copy/badges shared by dashboard, queue status, and history.
- [ ] Refresh the notification bell after mutations on the Notifications page.
- [ ] Verify all queue links use `queueId` consistently after the admin/legacy route cleanup.
- [ ] Add integration checks with the seeded demo accounts for: signed-out redirect, login, join, almost-ready, serve, history, notification read, logout, admin create/edit/serve/remove.
- [ ] Run `npx vitest run` and confirm the READ-ONLY service tests still pass after backend work.
- [ ] Run `npm run build`, `npm run lint`, and a production smoke test; record any remaining issues here before closing the file.