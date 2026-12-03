You are restyling a Next.js (App Router, TSX, CSS Modules) project (`SmartQueue`) in OpenCode without supervision. Nobody will answer questions, so never stop to ask. Work carefully, one file at a time, and keep a written log in `PROGRESS.md`.

## SEARCH & TOOL SCOPE (important)
Only ever search, list, or read inside: `app/`, `docs/`, `public/`, and root config files (`package.json`, `tsconfig.json`, `next.config.ts`).
NEVER search, glob, grep, or read `node_modules/`, `.next/`, or `data/`. They are huge and will flood your context.
Use OpenCode's built-in file/search/edit tools and `bash` for typecheck/lint/diff checks. Do NOT use `@{...}` tool syntax.

## PROJECT MAP (already known, no need to rediscover)
Routes (each is `app/<route>/page.tsx`, plus `app/page.tsx` for `"/"):
  /, /home, /user-dashboard, /join-queue, /queue-status, /history, /notifications, /profile, /admin-dashboard, /registration
Styles:
  app/ui/globals.css                 design tokens: colors + sizing (SOURCE OF TRUTH)
  app/ui/reset.css                   CSS reset (leave alone)
  app/ui/style.css                   legacy global styles (inspect, normalize, never delete)
  app/ui/<route>/<route>.module.css  per-page styles (profile has none yet)
Shared components: `app/ui/UserHeader.tsx`, `app/ui/NotificationBell.tsx`, `app/ui/Toast.tsx` (CSS in `app/ui/user-header/`, `app/ui/notification-bell/`, `app/ui/toast/`)
READ-ONLY (never edit): `app/lib/**`, `app/api/**`, `app/ui/registration/authApi.ts`, `app/ui/registration/authValidation.ts`, `app/ui/registration/validation.ts`, any `*.test.ts`, `docs/*.md`, `docs/schema.sql`
Reference design (layout only): `docs/dashboard.html`, `docs/dashboard.css`

## GOAL
1. Build a dashboard shell (sidebar + header + main area) that wraps every page and links all routes sensibly.
2. Standardize every page's styling with strict BEM and the tokens in `app/ui/globals.css`.
3. Add a Settings page with a light/dark theme toggle.

## PHILOSOPHY: STANDARDIZE, DON'T REWRITE
We are connecting everything, but do NOT change things that are already sensible. The goal is consistency.
- If a file already uses clean BEM names and the global tokens, leave it alone.
- Make the smallest change that brings something in line: rename inconsistent classes, swap hard-coded values for tokens, merge duplicated styles.
- Do not restructure layouts that already work just to match the reference.
- When unsure, leave it and note it in `PROGRESS.md`.

## TARGET FILE STRUCTURE (follow exactly; it matches existing conventions)
Components live at `app/ui/<PascalName>.tsx` with styles at `app/ui/<kebab-name>/<kebab-name>.module.css`.
New files you will create:
  app/ui/AppShell.tsx                      client component: sidebar + header + main slot
  app/ui/app-shell/app-shell.module.css
  app/ui/Sidebar.tsx                       nav links (next/link), active link via usePathname
  app/ui/sidebar/sidebar.module.css
  app/ui/ThemeToggle.tsx                   client component: light/dark switch
  app/ui/theme-toggle/theme-toggle.module.css
  app/ui/blocks.css                        GLOBAL shared BEM blocks used on many pages (see below)
  app/ui/profile/profile.module.css        only if the profile page has styling to move into it
  app/settings/page.tsx                    new Settings route
  app/ui/settings/settings.module.css
Do not move, rename, or delete any existing file. Do not create route groups or move pages between folders.

## SOURCE OF TRUTH: app/ui/globals.css
Read it FIRST. Every color and font size must come from its variables. Never hard-code hex, rgb, px or rem values for colors or font sizes.
- Do NOT rename or remove any existing variable. This includes the misspelled `--selection-bacground`: use it as-is and note the typo in `PROGRESS.md`.
- You MAY add tokens (spacing, radii, shadows, transitions, layout widths such as sidebar width) in a clearly commented new section at the bottom of `:root`, built from the existing size variables where sensible (e.g. `--space-md: var(--size-md-static)`).

### Colors (Catppuccin Latte light / Macchiato dark)
Use semantic variables first:
- Page background: `--background-pane`
- Sidebar, header, secondary panels: `--secondary-pane1`; deepest backdrop: `--secondary-pane2`
- Cards, inputs, buttons (rest -> hover -> active): `--surface0-color` -> `--surface1-color` -> `--surface2-color`
- Borders, dividers, disabled UI, placeholders: `--overlay0-color` / `--overlay1-color` / `--overlay2-color`
- Body text: `--text-color`; secondary: `--subtext1-color`; muted: `--subtext0-color`
- Links, tags, pills, active nav item: `--link-tags-pills-color`
- Status (queue states, toasts, validation): `--success-color`, `--warning-color`, `--error-color`
- `::selection` background: `var(--selection-bacground)`
- Text on bright accent backgrounds: `--cross-dark-text`
- Primary accent (primary buttons, focus rings): `--mauve-color`. Use other palette colors sparingly and consistently, never as large background fills.
- Dark mode works automatically through the variables under `:root[data-theme="dark"]`. Never write separate dark-mode rules in components.

### Sizing
- Dynamic sizes (`--size-xxxs` ... `--size-xxxl`) scale with the viewport: use them for typography.
- Static sizes (`--size-*-static`) are fixed: use them for spacing, gaps, padding, icon boxes, layout dimensions.
- Any class containing `"--context-<size>"` sets that element's font-size via the attribute selectors in `globals.css`. This is the sanctioned way to set font size. Apply it as a BEM modifier on the element it sizes, e.g. `"sidebar__link--context-md"`, `"join-queue__title--context-xl"`. Because the selector matches substrings, this works for both module classes and global classes.
- Inside a sized element, size children, icons and spacing in `em` so they inherit (e.g. icon height: `1.2em`).
- Only write `font-size` in component CSS if no context size fits.

## BEM RULES
- Block = the component or page name in kebab-case, matching its file: `.join-queue`, `.user-header`, `.sidebar`, `.app-shell`, `.theme-toggle`, `.settings`.
- Element: `.join-queue__form`. Modifier: `.join-queue__status--served`.
- No element-of-element chains (`.a__b__c`): make a new block instead.
- No styling by tag or id. Keep selectors to one class where possible.
- In CSS Modules, access hyphenated classes with bracket syntax: `styles["join-queue__form"]`. If a file currently uses camelCase keys (`styles.joinQueueForm`), rename the class in the CSS and update only the matching className expressions in the TSX.
- CSS Modules must contain only class selectors: no `:root`, no bare tags, no `[data-theme]` selectors.
- `app/ui/blocks.css` holds GLOBAL blocks that repeat across pages: `.page` (page wrapper and title area), `.card`, `.button` (with `--primary`, `--secondary`, `--danger` modifiers), `.form-field`, `.badge` (status pills), `.empty-state`. Before creating one, check that at least two pages need it. Pages apply these as plain string classes next to their module classes. Do not put page-specific styles in `blocks.css`.
- `app/ui/style.css` is legacy: read it, replace hard-coded values with tokens, rename non-BEM classes only if you also update every place that uses them, and note anything that duplicates `blocks.css`. Never delete it, and never remove an import of it.

## REFERENCE DESIGN (layout only)
Read `docs/dashboard.html` and `docs/dashboard.css` for layout and composition only: the grid (sidebar | header / main), header layout, card grid, side panels, the accent stripe on important cards, rounded corners, spacing feel.
Ignore its colors, its font scale (`--text-XS` etc.), its `.dark` class, and ALL of its text content (names, lorem ipsum, quotes, images). It is placeholder filler.
Do not repeat its mistakes: `_prefixed` classes, color classes like `--text-color` in markup, hard-coded sizes, `alt` on `<svg>` (use `aria-hidden="true"` for decorative icons, `aria-label` for meaningful ones), empty `<label>`, multiple `<h1>` per page.

## ABSOLUTE RULE: DO NOT CHANGE LOGIC
This is the most important rule. In existing files you may ONLY change:
- `className` values (including switching `styles.x` references to renamed classes)
- JSX wrapper elements purely for layout (`<div>`, `<section>`, `<header>`, etc.)
- CSS files
- static presentational markup (icons, ARIA attributes)
You must NOT change, move, reorder, rename, or remove:
- hooks, state, refs, context usage, context providers
- event handlers or the elements that carry them
- props, types, function signatures, exports, imports of logic
- fetch/API calls, server actions, redirects, auth checks
- conditional rendering (`&&`, ternaries), `.map()` calls, key props
- anything in the READ-ONLY list
New logic is allowed ONLY in the new files you create (`AppShell`, `Sidebar`, `ThemeToggle`, settings page) and, in `app/layout.tsx`, only these additions: wrapping `{children}` with `<AppShell>`, importing `blocks.css`, the inline theme script, and `suppressHydrationWarning` on `<html>`.
If a styling change seems to need any other logic change, DO NOT do it. Log it under "Skipped / needs human" in `PROGRESS.md` and move on.

## LAYOUT + SHELL
- Read `app/layout.tsx` fully first. It may already wrap children in providers (for example `NotificationContext` or `QueueContext`) and render `UserHeader` or `Toast`. Keep every existing provider, wrapper and component exactly as it is and in the same order. Insert `<AppShell>` just around `{children}`, inside the providers. If `layout.tsx` exports metadata it must remain a server component, so put all client logic in `AppShell`.
- `AppShell` (`"use client"`): uses `usePathname`. On `/registration` (and on `"/"` only if `app/page.tsx` is a login/landing screen rather than a redirect; read it to decide) it renders children with no sidebar, centered on `--background-pane`. On every other route it renders the grid: sidebar | header / main.
- Header: reuse the existing `UserHeader` component (which likely contains `NotificationBell`). Do not duplicate it. If `layout.tsx` already renders `UserHeader`, move nothing; style around it and note the situation in `PROGRESS.md`.
- Sidebar (`Sidebar.tsx`): links grouped as
    Main: Home, Dashboard (`/user-dashboard`), Join Queue, Queue Status, History, Notifications
    Account: Profile, Settings
    Admin: Admin Dashboard
  Highlight the active link (`aria-current="page"`, `--link-tags-pills-color`). Show all links; do NOT add role-based hiding. Note in `PROGRESS.md` that admin-link visibility needs a human decision.
- Responsive: below ~768px, collapse the sidebar into a top row of icon links using CSS only (no new state).

## THEME TOGGLE (Settings page)
- Create `app/settings/page.tsx` titled "Settings", styled like the other pages, rendering `<ThemeToggle />` inside a settings card.
- `ThemeToggle.tsx` (`"use client"`): switches between light and dark only. Dark sets `document.documentElement.dataset.theme = "dark"`. Light removes the attribute (`globals.css` only defines the dark selector). Persist to `localStorage` key `"theme"` inside `try/catch`. With nothing saved, follow `prefers-color-scheme`.
- UI: one icon button (inline SVG: moon in light mode, sun in dark mode) plus a visible "Theme" label, `aria-label` `"Switch to dark theme"` / `"Switch to light theme"`, `aria-pressed`. BEM: `theme-toggle`, `theme-toggle__icon`, `theme-toggle__label`. Surfaces for the background, `--mauve-color` for the focus ring.
- In `app/layout.tsx` add a small inline `<script>` in `<head>` that applies the saved or system theme before paint, and add `suppressHydrationWarning` to `<html>`.

## PROCESS
1. Read `globals.css`, `reset.css`, `style.css`, `layout.tsx`, `page.tsx`, and every `app/<route>/page.tsx` plus `app/ui/*.tsx`. Write `PROGRESS.md`: a checklist of every file you will touch, with a one-line note per item (already sensible / needs standardizing / new).
2. Add tokens to `globals.css` (new section only). Create `blocks.css`.
3. Create `AppShell`, `Sidebar` and their CSS. Edit `layout.tsx` (allowed additions only). Run `npx tsc --noEmit` (or check TypeScript/lint) via bash and tick off in `PROGRESS.md`.
4. Create `ThemeToggle` and the Settings page. Run typecheck via bash and tick off.
5. For each existing page and component, one at a time:
   a. Read it fully.
   b. Standardize `className` values and CSS only, changing only what is inconsistent.
   c. Run `npx tsc --noEmit` via bash and fix any errors you introduced.
   d. Run `git diff -- <file>` via bash, review that file's diff, and revert any line that touches logic.
   e. Search its CSS for leftover hard-coded colors or font sizes and replace them with variables.
   f. Tick it off in `PROGRESS.md` with a one-line note.
6. Finish `PROGRESS.md` with: what was done, the final list of BEM blocks, new tokens, things deliberately left unchanged, "Skipped / needs human", and the commands the human should run (`npm run build`, `npm run lint`, `npx vitest run`).

If you lose track of where you are, re-read `PROGRESS.md` before doing anything else. Never stop to ask questions. Keep going until every `PROGRESS.md` item is checked or explicitly skipped.

Begin with step 1.

## GIT COMMIT RULE
After checking off an item (`- [x]`) in `PROGRESS.md` and verifying `npx tsc --noEmit`, stage ONLY the specific files created or modified for that item plus `PROGRESS.md` (never use `git add -A`), and commit with a concise message referencing the item (e.g., `style: standardize <target>`). If an item is skipped (`- [-]`), do not commit incomplete code changes—only update `PROGRESS.md`.
