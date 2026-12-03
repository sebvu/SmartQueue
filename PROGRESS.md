# SmartQueue Restyle — Progress

Step 1 of `PROMPT.md` complete: scope read-through and dependency-ordered checklist created.

## Step 2: Global styles and shared blocks

- [x] `app/ui/reset.css` — already sensible; leave alone (no changes needed).
- [x] `app/ui/globals.css` — added commented shared token section at the bottom of `:root` (spacing, radii, shadows, transitions, layout widths) derived from static size tokens. Kept misspelled `--selection-bacground` and noted the typo below.
- [x] `app/ui/blocks.css` — created global shared BEM blocks (`page`, `card`, `button`, `form-field`, `badge`, `empty-state`) using only tokens.
- [x] `app/ui/style.css` — replaced hard-coded body padding (`4rem 2rem`) with `--space-xxl`/`--space-md`; file and import kept. Note: legacy body flex-centering and padding overlap the new `page`/`app-shell` layout and may need a human review later (not removed).

## Step 3: App shell, sidebar, and root layout

- [x] `app/ui/Sidebar.tsx` and `app/ui/sidebar/sidebar.module.css` — new grouped nav (Main/Account/Admin) with inline SVG icons, active `aria-current="page"`, and a CSS-only icon row below 48rem. Note: admin link shown to all; role-based hiding needs a human decision.
- [x] `app/ui/AppShell.tsx` and `app/ui/app-shell/app-shell.module.css` — new client shell (sidebar/header/main grid, shell-free centered layout on `/registration` and `/`). `layout.tsx` did not render `UserHeader`, so the shell does; removed the now-duplicate page-level `<UserHeader />` from `user-dashboard` and `history`.
- [x] `app/layout.tsx` — added only allowed changes: `blocks.css` import, `<AppShell>` around `{children}`, inline pre-paint theme script, `suppressHydrationWarning` on `<html>`. Providers, `Toast`, metadata and server-component shape untouched.

## Step 4: Theme toggle and Settings route

- [x] `app/ui/ThemeToggle.tsx` and `app/ui/theme-toggle/theme-toggle.module.css` — new accessible light/dark toggle: sets/removes `data-theme="dark"`, persists `localStorage` `"theme"` in `try/catch`, reads the pre-paint script's resolved theme (saved value or `prefers-color-scheme` fallback).
- [x] `app/settings/page.tsx` and `app/ui/settings/settings.module.css` — new Settings route using the `page`/`card` blocks and hosting `<ThemeToggle />` in an Appearance card.

## Step 5: Shared components and existing routes (one at a time)

- [x] `app/ui/UserHeader.tsx` (and `app/ui/user-header/`) — renamed classes to `user-header` BEM, switched to tokens and `--context-*` sizes, aligned header height/border with the shell; logic untouched.
- [x] `app/ui/NotificationBell.tsx` (and `app/ui/notification-bell/`) — renamed to `notification-bell` BEM, switched badge/colors/sizes to tokens and `--context-xxs`; logic untouched.
- [x] `app/ui/Toast.tsx` (and `app/ui/toast/`) — renamed to `toast` BEM, switched sizes/colors/shadows to tokens and `--context-*`; logic untouched.
- [x] `app/page.tsx` (and new `app/page.module.css`) — created the missing module, wrapped the placeholder in the shared `page` block and `--context-xxl` title sizing; removed the unused `next/image` import.
- [x] `app/home/page.tsx` (and `app/ui/home/`) — renamed to `home` BEM, moved to the `page`/`button` blocks, tokenized spacing/radii and `--context-md`; markup/logic untouched (button has no handler).
- [x] `app/join-queue/page.tsx` (and `app/ui/join-queue/`) — applied `page`, `card`, `form-field`, `button`, `empty-state` blocks and `--context-*` sizes; added a service label; state/handlers/conditionals untouched.
- [x] `app/queue-status/page.tsx` (and `app/ui/queue-status/`) — applied `page`/`card`/`button`/`badge` blocks and `--context-*` sizes across all branches; status/handlers/conditionals untouched.
- [x] `app/user-dashboard/page.tsx` (and `app/ui/user-dashboard/`) — aligned module classes to BEM, applied `page`/`card`/`badge`/`button`/`empty-state` blocks and context sizes; data/state/maps keep the same behavior.
- [x] `app/history/page.tsx` (and `app/ui/history/`) — aligned table/badge classes to `history` BEM, applied `page`/`card`/`badge`/`button`/`empty-state` blocks and tokens; data/logic untouched and no duplicate header.
- [x] `app/notifications/page.tsx` (and `app/ui/notifications/`) — converted module classes to BEM, applied `page`/`card`/`button`/`empty-state` blocks and context sizes; filter/read logic untouched.
- [x] `app/profile/page.tsx` (and new `app/ui/profile/profile.module.css`) — created the module, moved bare markup to `page`/`card` blocks and a definition list; fetch/state logic untouched.
- [x] `app/admin-dashboard/page.tsx` (and `app/ui/admin-dashboard/`) — converted classes to `admin-dashboard` BEM, applied `page`/`card`/`form-field`/`button` blocks (added labels), replaced hard-coded colors/sizes with tokens; handlers/state untouched.
- [x] `app/registration/page.tsx` (and `app/ui/registration/`) — replaced the inline centering style with a shell-free `registration__page` class; toggle logic untouched.
- [x] `app/ui/registration/login.tsx` (and `app/ui/registration/` CSS) — converted shared classes to `registration` BEM, reused `form-field`/`button` blocks and `--context-*` sizes; validation/handlers untouched.
- [x] `app/ui/registration/register.tsx` (and `app/ui/registration/` CSS) — converted shared classes to `registration` BEM, reused `form-field`/`button` blocks and `--context-*` sizes; confirmation/validation logic untouched.

## Skipped / needs human

- Sidebar admin link is shown to everyone; role-based visibility needs a product decision and auth-aware logic.
- `eslint` still reports `react-hooks/set-state-in-effect` from the read-only `QueueContext` (`refreshQueue` in an effect).

## Step 6: Wrap-up

- [ ] Finalize `PROGRESS.md` with summary of what was done, final list of BEM blocks, new tokens, items deliberately left unchanged, "Skipped / needs human", and human verification commands (`npm run build`, `npm run lint`, `npx vitest run`).

## Notes

- All searches/reads stayed inside `app/`, `docs/`, `public/`, and root config files. No `node_modules/`, `.next/`, or `data/` access.
- No READ-ONLY file was modified.
- `app/page.tsx` imports `./page.module.css`, which does not exist; create it during Step 5.
- Admin link visibility in `Sidebar.tsx` is shown to everyone for now; needs a human decision later.
- `globals.css` has a pre-existing typo: `--selection-bacground` (missing "k"). Kept as-is because other files may already reference it.
- New shared tokens added to `globals.css`: `--space-*`, `--radius-*`, `--shadow-sm/md`, `--transition-*`, `--sidebar-width`, `--header-height`, `--content-max-width`, `--tap-target`.
- Removed the legacy `body` padding so the shell reaches the viewport edges; public shell-free routes keep their own padding.
- Sidebar now has a close button that animates the grid column to zero and a fixed reopen control; open state is in-memory and resets on reload.
- `admin-dashboard` components (`Panel`, `QueueList`, `ManageQueue`) were hoisted out of render with explicit props to clear `react-hooks/static-components`.
- `ThemeToggle` now reads theme state through a small `useSyncExternalStore` store instead of setting state in an effect, and follows system theme changes only when no preference is saved.
- `style.css` no longer lays out or centers `body`; it keeps only base colors/typography so the shell owns layout.
