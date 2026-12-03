# HANDOFF.md

## Done

- T02 — global density and motion tokens (`app/ui/globals.css`): `--base-size: 0.6875rem`, `--base-response: 0.8vw`, `--higher-clamp-ratio: 1.8`; `xxxs` context text floored at `0.625rem`; global `prefers-reduced-motion: reduce` override added for transitions/animations.
- T03 — compact shared primitives (`app/ui/blocks.css`): `.page` gap/padding-block `lg → md`; `.card` gap `md → sm`, padding `lg → md`; `.card__body` gap `md → sm`; `.card__header` gap `sm → xs`; `.empty-state` padding `xl → lg`, gap `sm → xs`; `.button` padding `xs/md → xxs/sm`, radius `md → pill`; added `min-width: 0` to page/card text and flex containers and `max-width: 100%` to buttons. `--tap-target` min-heights and soft-card radius kept.
- T04 — registration form spacing (`app/ui/registration/login.tsx`, `register.tsx`, `registration.module.css`): attached the existing `.registration__form` class to both forms, made it a `xs`-gapped flex column with `min-width: 0`, added `margin-block-start: sm` above `.registration__submit`, condensed card gap `md → sm` and padding `lg → md`, and zeroed error margins.

## Verification

- `npx tsc --noEmit` passes.
- `npm run lint` was run because TSX was touched; it reports only the two baseline findings (`app/lib/QueueContext.tsx:73` error, `app/api/getQueues/route.ts:4` warning).
- Token-only spacing; no new hex, radii, durations, or font sizes.
- No browser available: form gaps and submit separation checked by CSS inspection only (form gap `xs` ≈ 17.6px, submit margin-top `sm` ≈ 22px on the 11px base scale). Pending manual visual check: submit invalid and valid data in both modes at 1440px and 768px; error appearance is expected to shift following fields by the error pill height.

## Next

- T05 — Rebuild the sidebar as the STYLE_GUIDE signature rail (`app/ui/sidebar/sidebar.module.css`, `app/ui/Sidebar.tsx`).

## Pending visual checks

- T02: denser global type scale and reduced-motion behaviour at 1440px/768px, light and dark.
- T03: denser shared page/card rhythm and tap targets at 1440px/768px.
- T04: registration field gaps, submit separation, and error-state layout at 1440px/768px.