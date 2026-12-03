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
- T10 — compact profile and settings (`app/ui/profile/profile.module.css`, `app/ui/settings/settings.module.css`): profile page gap `lg → sm`; unused `profile__card` gap `md → xs`; detail list gap `sm → xs`; detail row padding `sm → xs`; read-only badge gap `xs → xxs`; org-list gap `md → sm`; org gap `xs → xxs` and padding `sm/md → xs/sm`; queue-list gap `xs → xxs`; admin/error banners gap `sm → xs` and padding `sm/md → xs/sm`; form gap `md → sm`; action gap `sm → xs`; skeleton gap `sm → xs`; textarea min-height `7rem → 6rem`; empty-state padding `xl/lg → lg/md`; settings card gap added at `xs`; row gap `md → sm`. Read-only badge/grid row separators, org borders, and error banner emphasis kept.
- T11 — tightened public home (`app/ui/home/home.module.css`): hero gap `xl → md` (mobile `sm`), copy gap `lg → sm`, title set to `--size-xxxl` with `1.1` line-height and `-0.01em` tracking instead of `calc(xxxl * 2)`, logo gap `xs → xxs`, CTA padding `xs/lg → xxs/md`, `40ch` subtitle measure, `min-width: 0` on copy/title, nowrap title, and a 48rem rule that gives copy the full width. Title/logo center alignment, gradient, decorative logo, and CTA gradient emphasis kept.

## Verification

- `npx tsc --noEmit` passes.
- CSS-only task, so `npm run lint` was not required; its last run reported only the two baseline findings (`QueueContext.tsx:73`, `getQueues/route.ts:4`).
- Token-only spacing; the title now uses `--size-xxxl`; no new hex, radii, durations, or font sizes.
- Headless Firefox (Marionette) captured signed-out and signed-in CTA states in light and dark at 1440px and 768px, plus 200% zoom. Document width equals the viewport in every capture (no horizontal overflow); at 100% the document height equals the viewport, so the hero fits one screen. The title stays beside the intact logo at every size, and the CTA keeps its 57px tap height.
- The signed-in CTA ("Open dashboard") is normally skipped by an immediate redirect, so it was captured by temporarily bypassing that redirect/guard in `AppShell.tsx`; the file was restored before commit.

## Next

- T12 — Condense the admin dashboard (`app/ui/admin-dashboard/admin-dashboard.module.css`).

## Pending visual checks

- T02: denser global type scale and reduced-motion behaviour at 1440px/768px, light and dark.
- T03: denser shared page/card rhythm and tap targets at 1440px/768px.
- T04: registration field gaps, submit separation, and error-state layout at 1440px/768px.
- T05: sidebar rail at 1440px/768px, long-label truncation and titles, 200% zoom, collapsed/open, keyboard focus.
- T08: page-level loading cards (only the app-shell session loader was captured).