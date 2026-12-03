# HANDOFF.md

## Done

- T02 — global density and motion tokens (`app/ui/globals.css`): `--base-size: 0.6875rem`, `--base-response: 0.8vw`, `--higher-clamp-ratio: 1.8`; `xxxs` context text floored at `0.625rem`; global `prefers-reduced-motion: reduce` override added for transitions/animations.

## Verification

- `npx tsc --noEmit` passes.
- Token duplication grep returns no component-level redefinitions.
- No browser available, so the 1440px computed-typography check was done by inspection: `--size-rg` now resolves to ~19.8px at 1440px (was 24px, the ceiling) and ~17.1px at 768px; dynamic `xxxs` resolves to 8.1px and is floored to 10px; static `xxxs` stays 11.3px.
- Pending manual visual check: confirm the denser global type scale and reduced-motion behaviour in a browser at 1440px and 768px, light and dark.

## Next

- T03 — Compact shared page and card primitives (`app/ui/blocks.css`).
