# UI-PROGRESS.md — visual remediation backlog

Plan for fixing the current visual bugs and applying `STYLE_GUIDE.md` across the
whole repository.

**Hard constraint: styles only, no application logic.** Allowed edits are CSS
Modules, `globals.css`, `blocks.css`, `className`/`title` attributes, and value-only
markup needed to attach an existing CSS class. Do not change state, hooks, props,
handlers, imports, data flow, copy, or API code.

## Execution rules

- Work in task order, one task per commit.
- Before each task: `git status --short`; never stage unrelated work (`PROGRESS.md`,
  `AGENTS.md`, `data/`).
- After each task: `npx tsc --noEmit`; run `npm run lint` when TSX was touched.
- Stage only the task's listed files plus this progress file, then commit with the
  message given. Never use `git add -A`.
- Mark the task `[x]` in the same commit. Mark a task `[-]` and explain why if
  a style-only change cannot meet its acceptance criteria.
- Build, full tests, and browser passes happen at the checkpoint tasks, not after
  every CSS edit.
- Use only `globals.css` tokens: no new hex/rgb/hsl, no new radii, durations,
  scales, or font sizes in component modules.
- Keep all responsive breakpoints and existing reduced-motion blocks working.

## Baseline

- Branch: `feat/logic-ui-overhaul`.
- Pre-existing `npm run lint` findings: `app/lib/QueueContext.tsx:73` (error) and
  `app/api/getQueues/route.ts:4` (warning). Do not count either as a regression.
- Existing uncommitted work at plan time: `M PROGRESS.md`, `?? AGENTS.md`,
  `?? STYLE_GUIDE.md`, `?? UI-PROGRESS.md`.

## Tasks

- [x] **T01 — Commit the plan and style guide**
  - Files: `UI-PROGRESS.md`, `STYLE_GUIDE.md`
  - Change: Record the baseline and ordered backlog; commit the guide this plan
    applies.
  - Verify: `git status --short` shows only these two files staged.
  - Commit: `docs: add UI style remediation plan`

- [x] **T02 — Correct global density and motion tokens**
  - Files: `app/ui/globals.css`
  - Change: Apply the guide's density settings: `--base-size: 0.6875rem`,
    `--base-response: 0.8vw`, `--higher-clamp-ratio: 1.8`; floor `xxxs` text at
    `0.625rem` so it stays legible. Add the required global
    `prefers-reduced-motion: reduce` override for transitions/animations.
  - Accept: type no longer hits the `1.5rem` ceiling; motion collapses under
    reduced-motion; no component file redefines a token.
  - Verify: inspect computed typography at 1440px; grep shows no token duplicates.
  - Commit: `style: tune global density and reduced-motion defaults`

- [x] **T03 — Compact shared page and card primitives**
  - Files: `app/ui/blocks.css`
  - Change: Tighten `.page` gap, `.card` gap/padding, `.empty-state` padding, and
    `.button` padding; add `min-width: 0` where flex text can overflow. Keep pill
    and soft-card shape language.
  - Accept: every page inherits a visibly denser rhythm without losing tap targets
    or readable card separation.
  - Verify: check `/home`, `/registration`, `/user-dashboard`, `/settings` at
    1440px and 768px.
  - Commit: `style: compact shared page and card spacing`

- [x] **T04 — Fix registration form spacing and button separation**
  - Files: `app/ui/registration/login.tsx`, `app/ui/registration/register.tsx`,
    `app/ui/registration/registration.module.css`
  - Change: Attach the existing `.registration__form` class to both forms; make the
    form a spaced flex column and add `margin-block-start` to
    `.registration__submit`. Condense card padding to the new scale.
  - Accept: consistent field gaps, a clear gap above Sign In/Sign Up, no doubled
    gap around validation errors, no layout shift when errors appear.
  - Verify: submit invalid and valid data in both modes at 1440px and 768px.
  - Commit: `style: fix registration field and submit spacing`

- [x] **T05 — Rebuild the sidebar as the STYLE_GUIDE signature rail**
  - Files: `app/ui/sidebar/sidebar.module.css`, `app/ui/Sidebar.tsx`
  - Change: Clip the sidebar (`overflow: hidden`), keep it at `--sidebar-width`,
    give icons `flex: none`, labels `flex: auto; min-width: 0; width: 25ch` with
    single-line ellipsis, and add the guide's hover scale/padding/glow. Add
    `title` attributes to nav links so truncated labels stay recoverable.
  - Accept: no label or icon escapes the rail; every label truncates; hover shifts
    neighbors and never wraps; collapse still works at every viewport.
  - Verify: longest labels ("Admin Dashboard", "Notifications"), 200% zoom,
    collapsed/open, keyboard focus, 1440px and 768px.
  - Commit: `style: align sidebar with signature rail spec`

- [x] **T06 — Place the logo beside SmartQueue wordmarks**
  - Files: `app/ui/home/home.module.css`, `app/ui/user-header/user-header.module.css`
  - Change: Add `/logo.png` as a decorative `::after` on the home `SmartQueue!`
    heading and `::before` on the header `SmartQueue` brand. Use `inline-flex`,
    token gaps, `1em`-scale logo sizing, and `flex: none`; no JSX changes.
  - Accept: the logo sits immediately beside both wordmarks, is vertically
    centered, keeps aspect ratio, and does not push the wordmark out of view.
  - Verify: light/dark themes, 768px, 200% zoom; confirm no duplicate alt reading.
  - Commit: `style: add logo beside SmartQueue wordmarks`

- [x] **T07 — Vertically condense the user dashboard**
  - Files: `app/ui/user-dashboard/user-dashboard.module.css`
  - Change: Reduce page/card/columns gaps, stat gaps, service-row and notification
    summary padding; keep status-card emphasis and skeleton sizing.
  - Accept: roughly one viewport less scrolling at 1440px; first screen shows title,
    queue state, and the start of Open services without cramped line-height.
  - Verify: in-queue, not-in-queue, loading, error, empty; 1440px and 768px.
  - Commit: `style: condense user dashboard vertical rhythm`

- [x] **T08 — Condense join-queue and queue-status**
  - Files: `app/ui/join-queue/join-queue.module.css`,
    `app/ui/queue-status/queue-status.module.css`
  - Change: Tighten card gaps, detail padding, actions margin, stat tiles, and
    status rows; keep served/almost-ready emphasis and primary-action prominence.
  - Accept: forms fit without excess vertical gaps; action groups stay separated
    from details; no stat label/value overlap.
  - Verify: open/closed queue, already-in-queue, served, loading, error, 768px.
  - Commit: `style: condense queue action pages`

- [x] **T09 — Compact history and notifications lists**
  - Files: `app/ui/history/history.module.css`,
    `app/ui/notifications/notifications.module.css`
  - Change: Reduce table cell, notification-row, header, and empty-state padding;
    preserve horizontal table scrolling and unread emphasis.
  - Accept: more rows visible per viewport; date/outcome stay on one line; long
    notification text still wraps; no horizontal overflow outside the table.
  - Verify: populated, empty, error, unread/read, 768px, 200% zoom.
  - Commit: `style: compact history and notification lists`

- [x] **T10 — Compact profile and settings**
  - Files: `app/ui/profile/profile.module.css`, `app/ui/settings/settings.module.css`
  - Change: Reduce card, row, org, action, and textarea spacing; keep read-only and
    account-access grouping clear.
  - Accept: account details and edit form are denser but section boundaries remain
    obvious; labels stay aligned with values; textarea remains usable.
  - Verify: details, edit, saved, loading, error, admin/no-admin, 768px.
  - Commit: `style: compact profile and settings layout`

- [x] **T11 — Tighten the public home layout**
  - Files: `app/ui/home/home.module.css`
  - Change: Reduce hero gap and CTA padding, align the heading with the new logo
    treatment, and size the title through the context/token scale.
  - Accept: hero fits one desktop viewport with the logo intact; CTA remains the
    primary visual target; wrapping stacks cleanly below 768px.
  - Verify: signed-in/out CTA, light/dark, 1440px, 768px, 200% zoom.
  - Commit: `style: tighten public home spacing`

- [x] **T12 — Condense the admin dashboard**
  - Files: `app/ui/admin-dashboard/admin-dashboard.module.css`
  - Change: Reduce list, panel, form, action, and content padding/gaps while
    preserving the fixed queue rail on desktop and the column stack below 48rem.
  - Accept: more of the queue and line is visible without scrolling; action groups
    stay separated; no panel header or user row collisions.
  - Verify: list, manage, create, edit, confirm, loading, denied, empty, 768px.
  - Commit: `style: condense admin dashboard layout`

- [x] **T13 — Apply single-line truncation and titles repo-wide**
  - Files: `app/ui/Sidebar.tsx`, `app/ui/UserHeader.tsx`,
    `app/ui/history/history.module.css`, `app/ui/notifications/notifications.module.css`,
    `app/ui/admin-dashboard/admin-dashboard.module.css`,
    `app/ui/profile/profile.module.css`, `app/ui/user-dashboard/user-dashboard.module.css`
  - Change: For every user/service/queue name, add `min-width: 0`, `nowrap`,
    `overflow: hidden`, and `text-overflow: ellipsis`; add `title` attributes in TSX
    where the full value would otherwise be unrecoverable. Descriptions stay
    multi-line clamped to three lines.
  - Accept: no name escapes its container at 200% zoom; full values remain
    recoverable via native titles; prose still wraps.
  - Verify: long seeded and temporary long names across all affected pages.
  - Commit: `style: truncate long names consistently`

- [x] **T14 — Normalize hover, focus, and target sizes**
  - Files: `app/ui/*/*.module.css` (only rules that need it)
  - Change: Pair every hover-only affordance with `:focus-visible`, add the guide's
    `1.05`/`1.08`/`1.1` scale only where interaction warrants it, and ensure
    interactive targets are at least `--tap-target`.
  - Accept: keyboard focus is never invisible; no new durations; motion exits
    symmetrically from the resting rule.
  - Verify: keyboard-only pass over header, sidebar, buttons, filters, menus,
    toasts, admin rows.
  - Commit: `style: normalize hover and focus affordances`

- [x] **T15 — Remove the legacy blue token reference**
  - Files: `app/ui/user-dashboard/user-dashboard.module.css`
  - Change: Replace `--blue-color` on the waiting dot with the sanctioned
    `--sky-color`/`--sapphire-color` token, then remove the unused `--blue-color`
    declarations from `globals.css` if grep confirms no other consumers.
  - Accept: the waiting dot keeps equivalent contrast in both themes; guide grep
    for `--blue-color` returns zero.
  - Verify: light/dark queue-status and dashboard waiting badges.
  - Commit: `style: replace legacy blue token reference`

- [x] **T16 — Final repository-wide verification**
  - Files: `UI-PROGRESS.md`
  - Change: Run the guide's validation greps and record results; confirm every task
    is checked or explicitly blocked.
  - Verify: `npx tsc --noEmit`; `npm run lint` (only the two baseline findings);
    `npm test`; `npm run build`; manual light/dark pass of `/home`, `/registration`,
    `/user-dashboard`, `/join-queue`, `/queue-status`, `/history`,
    `/notifications`, `/profile`, `/settings`, `/admin-dashboard` at 1440px, 768px,
    and 200% zoom.
  - Accept: zero new lint/type/test/build failures; no horizontal overflow except
    the intentional history table scroll; reduced-motion and keyboard pass.
  - Results: validation greps return zero hits for `--base-color`, `--mantle-color`,
    `--crust-color`, `--blue-color`, and `calc(var(--size)`; the only
    `transition-duration`/`0.2s`/`0.5s` hit is the sanctioned reduced-motion block
    in `globals.css`. `npx tsc --noEmit` passes, `npm run lint` reports only the two
    baseline findings, `npm test` passes 107/107, and `npm run build` succeeds.
  - Browser results: headless Firefox 161 at 1440px, 768px, and a 720px viewport
    (the layout equivalent of 200% zoom), light and dark, signed in and out,
    reports no document horizontal overflow; history keeps its internal table
    scroll. Eight Tab stops all show a focus ring. With
    `ui.prefersReducedMotion` enabled, transitions and animations compute to
    `0.00001s`. Waiting, almost-ready, invalid-form, collapsed-sidebar, manage,
    and empty-queue states were also inspected.
  - Commit: `chore: verify UI style remediation`

## Task count

**Total tasks: 16.** T01–T16 are complete; no items are blocked.