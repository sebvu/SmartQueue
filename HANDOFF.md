# HANDOFF.md

## Done

- T02 — global density and motion tokens (`app/ui/globals.css`): `--base-size: 0.6875rem`, `--base-response: 0.8vw`, `--higher-clamp-ratio: 1.8`; `xxxs` context text floored at `0.625rem`; global `prefers-reduced-motion: reduce` override added for transitions/animations.
- T03 — compact shared primitives (`app/ui/blocks.css`): `.page` gap/padding-block `lg → md`; `.card` gap `md → sm`, padding `lg → md`; `.card__body` gap `md → sm`; `.card__header` gap `sm → xs`; `.empty-state` padding `xl → lg`, gap `sm → xs`; `.button` padding `xs/md → xxs/sm`, radius `md → pill`; added `min-width: 0` to page/card text and flex containers and `max-width: 100%` to buttons. `--tap-target` min-heights and soft-card radius kept.
- T04 — registration form spacing (`app/ui/registration/login.tsx`, `register.tsx`, `registration.module.css`): attached the existing `.registration__form` class to both forms, made it a `xs`-gapped flex column with `min-width: 0`, added `margin-block-start: sm` above `.registration__submit`, condensed card gap `md → sm` and padding `lg → md`, and zeroed error margins.
- T05 — sidebar signature rail (`app/ui/sidebar/sidebar.module.css`, `app/ui/Sidebar.tsx`): locked the rail to `--sidebar-width` with `overflow: hidden`; rebuilt links as pill cards on `--secondary-pane2` with `--radius-xl`, `--shadow-sm`, hover/focus `scale(1.05)` + padding + text-color glow on `--transition-base`; icons are fixed `--space-lg` squares; labels are `flex: auto`, `width: 25ch`, `min-width: 0` with single-line ellipsis; added `title` to each nav link; raised the toggle to `--tap-target` with `scale(1.1)`; kept the 48rem horizontal rail and active-state bar.
- T06 — logo beside wordmarks (`app/ui/home/home.module.css`, `app/ui/user-header/user-header.module.css`): home title is `inline-flex` with a `1em` decorative `::after` logo and `--space-xs` gap; header brand is `inline-flex`, `flex: none`, with a `1em` `::before` logo and `--space-xxs` gap. Both logos are `background-size: contain`, non-repeating, centered, and `flex: none`. No JSX changed, so the generated pseudo-images add no duplicate alt text.
- T07 — condensed user dashboard (`app/ui/user-dashboard/user-dashboard.module.css`): page gap `lg → xs`, error-banner padding `sm/md → xs/sm`, skeleton gap/padding `sm/xs → xs/xxs` (line sizing kept), status-card and status-top gaps `sm → xs`, stats gap `xl → sm` (mobile `lg → sm`), columns gap `lg → sm`, panel gap `sm → xxs`, panel-header gap `sm → xs`, service-row gap/padding `sm → xs/xxs`, notification-row padding `sm → xxs`, empty-inline gap `xs → xxxs`. Status-card border and skeleton line heights unchanged.
- T08 — condensed queue action pages (`app/ui/join-queue/join-queue.module.css`, `app/ui/queue-status/queue-status.module.css`): join card gap `md → sm`, detail gap `sm → xs` + padding `md → sm`, action gap `sm → xs` + margin `xs → xxs`, notice gap/padding `xs/sm → xxs/xs`; status stats gap `sm → xs`, stat padding `sm → xs` + `min-width: 0`, status-row and action gaps `sm → xs`, served-card gap `sm → xs`. Served left border and primary-action emphasis kept.
- T09 — compact history and notification lists (`app/ui/history/history.module.css`, `app/ui/notifications/notifications.module.css`): page gaps `lg → md`; both headers `sm/xs → xs/xxs`; error banners `sm/md → xs/sm` padding with `sm → xs` gaps; skeletons `sm/lg → xs/md`; history table header/cells `sm/md → xs/sm` (`xs` inline at ≤34rem); notification rows `md → xs/sm`, filter and mark-one buttons `xxs/sm → xxxs/xs`, actions gap `xs → xxs`; empty states `xl/lg → lg/md`. Table overflow scrolling and unread tint/icon/bold emphasis kept.

## Verification

- `npx tsc --noEmit` passes.
- `npm run lint` was last run on TSX changes at T05; T06–T08 touched CSS only.
- Token-only spacing; no new hex, radii, durations, or font sizes. Logo sizing uses `1em`.
- Headless Firefox (Marionette) screenshots verified `/home` and the authenticated `/user-dashboard` header in light and dark at 1440px, in light/dark at 768px, and at 200% zoom. The logo sits centered beside both wordmarks without pushing the brand or title out of view; it keeps its 1:1 aspect ratio. CSS-generated content keeps the accessible names unchanged.
- T07 dashboard states verified via headless Firefox (Marionette) at 1440px and 768px in light; in-queue also dark at 1440px. Loading was captured with the two API handlers delayed, and error with them returning 404 (both restored afterwards). Measured document height at 1440px: in-queue 1405 → 1240px and not-in-queue 1275 → 1125px. The first screen keeps the title, full queue state, and the start of Open services; line-height stays readable, and the status-card border/skeleton line sizing are untouched.
- T08 states verified via headless Firefox (Marionette) at 1440px and 768px: join-queue open/closed/already-in-queue/error and queue-status waiting/almost-ready/served/error. Stat labels clear their values with no overlap, action groups stay separated from details, and the served left border plus primary actions remain prominent. Error states were forced by temporarily removing the API route files, then restored.
- T09 states verified via headless Firefox (Marionette) at 1440px, 768px, and 720px (200% zoom equivalent): history populated/error and notifications populated/unread/empty/read/error. Date and outcome cells stay on one line, long injected notification copy wraps, a long injected service name wraps inside the table, and document width stays equal to the viewport at 720px. Error states were forced by temporarily moving the two API route files, then restoring them. `npx tsc --noEmit` passes; `npm run lint` reports only the two baseline findings.

## Next

- T10 — Compact profile and settings (`app/ui/profile/profile.module.css`, `app/ui/settings/settings.module.css`).

## Pending visual checks

- T02: denser global type scale and reduced-motion behaviour at 1440px/768px, light and dark.
- T03: denser shared page/card rhythm and tap targets at 1440px/768px.
- T04: registration field gaps, submit separation, and error-state layout at 1440px/768px.
- T05: sidebar rail at 1440px/768px, long-label truncation and titles, 200% zoom, collapsed/open, keyboard focus.
- T08: page-level loading cards (only the app-shell session loader was captured).