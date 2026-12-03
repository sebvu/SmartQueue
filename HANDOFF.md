# Handoff

## Progress

- Login and registration now `await refresh()` after a successful `POST` so the new `/api/auth/me` identity is loaded before navigating. A failed refresh leaves the visitor on `/registration` instead of briefly entering the app with no session.
- `SessionProvider` exposes a monotonic `sessionVersion` that increments after every `refresh()` and in the `finally` of `logout()`, even when the same account signs back in.
- `SessionBoundary` keys the notification/queue providers by `${userId}:${sessionVersion}`. Every sign-in, sign-out, or explicit refresh therefore remounts both stores, discarding the prior account's queue entry, notifications, and toast before their mount fetches run.
- `logout()` clears the identity in a `finally`, so a failed logout request cannot leave stale account state mounted.

## Current state

- `npx tsc --noEmit` passes.
- `npx eslint` passes on `SessionProvider.tsx`, `SessionBoundary.tsx`, `login.tsx`, and `register.tsx`.
- Flow: sign in as A -> new session hydrates -> providers remount to A's data; log out -> providers remount to signed-out; sign in as B -> remount again, so A's queue and notifications cannot reappear.
- Login/register still navigate to `/home`; pointing them at `/user-dashboard` is item B3.

## Blockers and READ-ONLY notes

- `QueueContext.tsx` and `NotificationContext.tsx` live under READ-ONLY `app/lib/**` and expose no shared `refresh()` (notifications have no refresh at all). The conditional remount through the editable `SessionBoundary` is used instead of adding refresh methods to those contexts.
- Notification state initializes from the `mockNotifications` seed before its mount fetch; this is still expected until item C replaces the seed with a real loading/error flow.
- No backend or schema change was needed.

## Exact next item

- [ ] Show the signed-in name and role in `UserHeader`; add an account menu with Profile, Settings, and Log out.