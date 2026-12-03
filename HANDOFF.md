# Handoff

## Progress

- `UserHeader` now shows the signed-in account's name and role (Member / Administrator) with an initials avatar.
- Added an accessible account menu with Profile, Settings, and Log out. The trigger uses `aria-haspopup="menu"` / `aria-expanded` / `aria-controls`, the menu uses `role="menu"` with `menuitem` entries, and Escape closes it and returns focus to the trigger.
- The menu closes on outside pointer presses, on selecting a menu action, and on route changes. Log out still clears the session through `SessionProvider` and redirects to `/registration`.
- The old standalone header log-out button was folded into the menu. On narrow screens the duplicate header nav is hidden, the account control stays visible, and long names truncate.
- `UserHeader` only renders the account control when a `user` exists, so a public or signed-out shell never shows anonymous account chrome.

## Current state

- `npx tsc --noEmit` passes.
- `npx eslint app/ui/UserHeader.tsx` passes.
- Touched files: `app/ui/UserHeader.tsx`, `app/ui/user-header/user-header.module.css`, `PROGRESS-LOGIC.md`, `HANDOFF.md`.
- No READ-ONLY, backend, schema, or `agent.sh` changes.

## Blockers and READ-ONLY notes

- None for this item.
- The role shown is the account-level role from `/api/auth/me`; per-queue owner/admin identity is still unavailable until the READ-ONLY `/api/auth/me` expansion is done (tracked in section E).
- Menu focus remains in normal DOM tab order rather than a trapped roving tabindex; Escape and outside-click dismissal are covered.

## Exact next item

- [ ] Gate `/admin-dashboard` client-side to admins; show a clear "no admin access" state for ordinary users instead of a broken queue list.