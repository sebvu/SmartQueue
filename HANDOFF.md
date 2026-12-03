# Handoff

## Progress

- Added expired-session handling to `app/ui/SessionProvider.tsx`. While a user is signed in, the provider wraps `window.fetch` and watches same-origin `/api/*` responses for `401`.
- The first `401` calls `expireSession`, which clears the session store, resets the user ref, and `router.replace`s to `/registration`. Clearing the user also remounts `NotificationProvider`/`QueueProvider` through `SessionBoundary`, so queue and notification state are discarded instead of leaving a stale "not in a queue" screen.
- Concurrent `401`s are ignored because the user ref is nulled immediately and a `redirectingRef` guard blocks repeat redirects until a successful session load.
- `401`s from `/api/auth/me` while already signed out (the normal signed-out answer) do not trigger an extra redirect.
- Logout now also nulls the user ref so any in-flight `401` after signing out is a no-op.

## Current state

- `npx tsc --noEmit` passes.
- `npx eslint app/ui/SessionProvider.tsx` passes with no warnings.
- Covered paths: a signed-in fetch that receives `401` clears identity/queue/notification state and lands on `/registration` once; a signed-out visitor receives no redirect loop.

## Blockers and READ-ONLY notes

- `app/lib/api.ts` is READ-ONLY, so the `401` signal is observed with a client-side fetch interceptor in the editable session provider rather than by changing the API helpers. Callers in READ-ONLY `QueueContext`/`NotificationContext` are covered without edits.
- `401`s from mutation endpoints also expire the session, which is correct for an expired cookie but means a genuine auth failure (such as rejected login credentials) is treated the same way; the user is already on `/registration` in that case, so no visible problem.
- Login and registration still `router.push("/home")` and do not call `refresh()`; the next item covers shared state refresh after auth changes.

## Exact next item

- [ ] Refresh session, queue, and notification state after login/register/logout so data never carries over between accounts.