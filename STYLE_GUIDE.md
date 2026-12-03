# STYLE_GUIDE.md — "Soft Catppuccin Kanban" visual language

This document describes the visual language of this project so another agent can reproduce it without reading application logic. It covers tokens, the sidebar signature, motion, BEM conventions, typography, component recipes, and accessibility expectations.

**This guide is project-agnostic.** All design values come from the shared `globals.css` (size contexts, Catppuccin theme pair, spacing, radii, shadows, transitions, layout metrics). `globals.css` is the canonical token file; components consume it and never redefine its tokens. Keep the guide's structure and intent while remapping names to whatever `globals.css` exports.

## 0. Non-negotiables

- **Palette:** Catppuccin only — Latte for light, Macchiato for dark. Theme is switched by `data-theme` on `<html>`. Components never hardcode hex; they consume semantic tokens (`--background-pane`, `--text-color`, `--lavender-color`, etc.).
- **Shape language:** everything is a pill or a soft card. Radii come from `--radius-*`; surfaces use `--radius-xl`, the header shell uses `--radius-pill`, icon buttons use `50%`. There are essentially no square corners.
- **Depth:** depth comes from *translucent fills, inset shadows, and outer colored glows* — not from offset drop shadows. Use `--shadow-sm` / `--shadow-md` where a neutral lift is enough. Example card shell:
  ```css
  background-color: rgb(from var(--background-pane) r g b / 0.85);
  box-shadow: rgb(from var(--secondary-pane2) R G B / 0.85) 0 0 6px 8px inset;
  border-radius: var(--radius-xl);
  ```
- **Mood:** dense, compact, slightly glassy overlay on a full-bleed photograph. The background image is fixed, `cover`, `background-blend-mode: hard-light`, and swaps with the theme.
- **Desktop-first.** No mobile breakpoints. Horizontal overflow is an accepted feature of the board.

## 1. Tokens

Everything routes through the size levers in `globals.css`:

```css
--base-size: 0.75rem;
--base-response: 1vw;
--base-static-multiplier: 2.5;
--lower-clamp-ratio: 0.5;
--higher-clamp-ratio: 2;
--size-scale-down-ratio: 0.8;
--size-scale-up-ratio: 1.2;
--size-rg: clamp(
  var(--base-size) * var(--lower-clamp-ratio),
  var(--base-size) + var(--base-response),
  var(--base-size) * var(--higher-clamp-ratio)
);
```

`--size-sm/xs/xxs/xxxs` step *down* by `0.8`; `--size-md/lg/...` step *up* by `1.2`. The `*-static` variants multiply `--base-size` by `2.5` and then step by the same ratios, so they never respond to viewport.

The shared tokens built on that scale:

| Group | Tokens |
|---|---|
| Spacing (static) | `--space-xxxs`, `--space-xxs`, `--space-xs`, `--space-sm`, `--space-md`, `--space-lg`, `--space-xl`, `--space-xxl`, `--space-xxxl` |
| Radii | `--radius-sm`, `--radius-md`, `--radius-lg`, `--radius-xl`, `--radius-pill` |
| Shadow | `--shadow-sm`, `--shadow-md` |
| Transition | `--transition-fast` (120ms ease), `--transition-base` (200ms ease), `--transition-slow` (320ms ease) |
| Layout | `--sidebar-width`, `--header-height`, `--content-max-width`, `--tap-target` |

Semantic color tokens: `--background-pane`, `--secondary-pane1`, `--secondary-pane2`, `--text-color`, `--subtext0/1-color`, `--link-tags-pills-color`, `--success-color`, `--warning-color`, `--error-color`, `--selection-bacground`, `--cursor-background`, plus the full `--rosewater-color … --lavender-color` ramp and `--cross-dark-text`.

**Recommended adjustment for a new project:** drop `--base-size` from `0.75rem` to **`0.6875rem`**, set `--base-response: 0.8vw`, and set `--higher-clamp-ratio: 1.8`. The default values hit the `1.5rem` ceiling almost immediately on desktop, so body text renders around 24px and density is lost. Because spacing and radii are static derivations, lowering the base tightens them as well, keeping proportions intact. Do not go below `0.625rem` (10px).

Never write raw `px` for type. Use `rem`, `ch`, `clamp()`, `--space-*`, and context classes.

### Accessor model

Context classes set `font-size` directly through attribute-substring selectors:

```css
[class*="--context-xxs"] {
  font-size: var(--size-xxs);
}
```

So the accessor no longer publishes a `--size` custom property. Consequences:

- `_text` sets family only; font size comes from a `--context-*` class.
- Component internals size with `--space-*` tokens, not `calc(var(--size) * n)`.
- `--context-xxs` also substring-matches `--context-xxs-static`, so the static rules **must stay after** the dynamic ones. Preserve that order in `globals.css`.

## 2. The sidebar — signature pattern

This is the most load-bearing piece of the style. It must stay **as minimal as physically possible**: a header row and a flat project list, nothing else. The width is fixed by `--sidebar-width`; it is a hard rail, not a resizable panel.

**Rules:**

1. **No wrapping, ever.** Every label is single-line and ellipsized.
2. **No overflow escape.** The sidebar clips (`overflow: hidden`) and each text node owns its own truncation.
3. **Hover grows and shifts neighbors.** The item scales `1.05`, gains vertical padding, and expands its glow. Because the list is a flex column, the padding increase and scale visually push the rows above/below outward. That displacement *is* the interaction.
4. **Collapse is width-based**, not `display: none`: `.sidebar--close { width: 0; padding: 0; }` on top of `overflow: hidden`.

```css
#sidebar {
  flex: none;
  display: flex;
  flex-direction: column;
  gap: var(--space-lg);
  padding: var(--space-md);
  width: var(--sidebar-width);
  overflow: hidden;
  transition:
    width var(--transition-slow),
    padding var(--transition-slow);
  background: linear-gradient(
    rgb(from var(--background-pane) r g b / 0.6) 90%,
    var(--background-pane)
  );

  &.sidebar--close {
    width: 0;
    padding: 0;
  }
}

.projects__item {
  display: flex;
  align-items: center;
  gap: var(--space-xxs);
  width: 100%;
  padding: var(--space-xxs) var(--space-sm) var(--space-xxs)
    var(--space-xxs);
  background-color: var(--secondary-pane2);
  border-radius: var(--radius-xl);
  box-shadow: var(--shadow-sm);
  transition:
    transform var(--transition-base),
    padding var(--transition-base),
    box-shadow var(--transition-base);

  &:hover {
    transform: scale(1.05);
    padding-top: var(--space-xs);
    padding-bottom: var(--space-xs);
    box-shadow:
      rgb(from var(--text-color) r g b / 0.24) 0 0 8px 3px,
      inset rgb(from var(--text-color) r g b / 0.1) 0 0 2px 5px;
  }
}

.projects__name {
  width: 25ch; /* deliberately wider than the rail so truncation happens */
  min-width: 0;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  color: var(--subtext1-color);
}
```

The icon wrapper is a fixed `--space-lg` square with `flex: none`, so the icon never squashes when the name truncates. Keep `flex: none` on icons and `flex: auto` on the label. Mirror this on any flex child that contains truncating text (`min-width: 0`).

The collapse toggle lives in the header with `scale(1.1)` on hover — subtle, never a bounce.

## 3. Animation spec

Motion is short, uniform, and decorative only. All durations come from the transition tokens.

| Interaction | Property | Duration / easing |
|---|---|---|
| Button / icon hover | `transform: scale(1.08)`–`scale(1.1)` | `--transition-fast` |
| Card hover | `scale(1.05)` + padding + glow | `--transition-base` |
| Sidebar collapse | `width` / `padding` | `--transition-slow` |
| Dialog open | `@keyframes openModal` `scale(0) → scale(1)` | `--transition-slow` |
| Dialog close | `closeModal` `scale(1) → scale(0)` | `--transition-slow` |
| Backdrop | `gradualBlur` to `backdrop-filter: blur(2px)` | `--transition-slow`, `forwards` |
| Theme switch | token swap, sometimes backed by a slider transform | `--transition-base` |

The pattern is always: declare the `transition` shorthand on the base rule, then change the property in `:hover` / `:focus` / `[open]`. Write the transition on the resting state so the exit animates symmetrically.

```css
.___button {
  transition: transform var(--transition-fast);

  &:hover {
    transform: scale(1.08);
  }
}
```

Never animate layout-heavy properties beyond the deliberate sidebar and card-padding cases. Never exceed `--transition-slow`, never bounce/elastic, never rotate beyond the one switch knob.

**Missing but required:** a `prefers-reduced-motion` block that sets `transition-duration: 0.01ms` and `animation-duration: 0.01ms` globally. The reset only uses the query for `interpolate-size`, so motion is currently unconditional.

## 4. BEM conventions

Strict `block__element--modifier`. Elements are named for their block, modifiers are states.

- `todo`, `todo__header`, `todo__add-item-button`, `item--priority-high`, `item--checked`, `sidebar--close`
- A modifier that belongs to the block rides the same element: `class="sidebar sidebar--close"`.
- State selectors combine modifiers: `&.item--checked` nested inside `.item--priority-high`.
- Boolean UI state is a modifier class, not an attribute, unless the attribute has meaning (`data-project`, `data-theme`).

Framework utilities are prefixed and appended with a visual pipe in markup:

```html
<button class="header__add-todo | _text --context-xxs">Add Todo List</button>
```

Utility set: `_text`, `_text--header-font`, `_text--bold`, `_text--italic`, `--context-rg…--context-xxxs` and the `-static` variants. Utilities may combine on one element with BEM, never replace it. Because the context accessors rely on substring matching, their class strings must be kept literal.

One stylesheet per region (`header.css`, `sidebar.css`, `main.css`, `footer.css`, `dialog.css`), all imported from one exporter after `reset.css` and `globals.css`. Nesting is expected and one level of `&` is fine.

## 5. Typography and overflow

- Headers: **Arvo Bold** (`_text--header-font`). Body/UI: **Martian Mono SemiExpanded** (`_text`). Both `font-display: swap`. Monospace is what gives the dense terminal feel; do not substitute a proportional face.
- Base `line-height: 1.5` from the reset; antialiased.
- Hierarchy is built with context steps, not weights. Only `_text--bold`, headings, and the `*` required marker use bold.
- Cards use `--context-sm`, headers `--context-rg`, sidebar lists `--context-xxxs`, footer `--context-xxxs`. Nothing is set below the `xxxs` step.
- **Single-line truncation everywhere a name appears:**
  ```css
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  min-width: 0;
  ```
  Add `title="…"` so the full value is recoverable.
- **Multi-line truncation** only for descriptions, clamped to 3:
  ```css
  display: -webkit-box;
  -webkit-line-clamp: 3;
  -webkit-box-orient: vertical;
  overflow: hidden;
  ```
- Long-form copy uses `text-wrap: pretty` on `p` and `text-wrap: balance` on headings (from the reset), and `overflow-wrap: break-word`.
- Keep a measure of 60–75ch for prose (`--content-max-width` bounds the container); labels stay `ch`-bounded.
- Minimum practical size: `xxxs` of `rg` is already ~0.5×, so if `--base-size` is lowered, floor that step at roughly 10–11px rather than compounding the full `0.8` chain.

## 6. Component recipes

**Header** — a single `--radius-pill` shell, `--header-height` minimum, translucent background-pane fill, `--shadow-sm`, content centered with `--space-sm` gap. Contains square icon buttons (`background: none; border: none; aspect-ratio: 1/1; min-width: var(--tap-target)`) that gain `scale(1.1)`, a `3px` text-color ring, and `50%` radius on hover/focus. Primary actions use pill padding (`var(--space-xxs) var(--space-sm)`) with `--lavender-color` = create, `--error-color` = destructive, and a `0 0 15px` text-color glow. Header buttons hide via `#header:has(+ #main[data-project=""])`.

**Board** — horizontal flex, `overflow-x: scroll`, `gap: clamp(var(--space-xl), 5%, var(--space-xxxl))`, cards `clamp(200px, 25%, var(--content-max-width))` with `flex: none`. Card corners are `--radius-xl`; each card header stacks title and buttons centered.

**Items** — `padding-left: 4ch`, `list-style-type: "• "`, hover/focus wash of 50% lavender, hairline separators via `:not(:last-child)::before` at `width: 80%`. Priority is a 10px inset left bar: `--maroon-color` high, `--warning-color` medium, `--lavender-color` low; checked state adds an inset `--success-color` glow on the right. Priority is never conveyed by text alone.

**Dialog** — native `<dialog>`, `width: min(600px, 90%)`, `var(--space-md) var(--space-xl)` padding, background-pane fill, `--radius-xl`, `4px solid var(--secondary-pane2)` border, `--shadow-md`, fixed position. Absolute icon buttons at the top corners (`--error-color` exit left, `--lavender-color` delete right), each at least `--tap-target`. Fields stack label over control, centered; inputs are `--secondary-pane1`-filled with `--secondary-pane2` borders and `--radius-md`, plus `:user-valid` / `:user-invalid` `--success-color` / `--error-color` glow and `✖`/`✓` pseudo-elements. Errors list is a 20% `--error-color` wash and `:empty` collapses its padding. Add `::backdrop` blur.

**Footer** — flat background-pane bar, centered, `xxxs` text, links `--link-tags-pills-color` and 60%-opacity once visited.

## 7. Accessibility and best practices

- Pair every `:hover` visual with `:focus`/`:focus-visible`.
- Keep interactive targets at `--tap-target` or larger.
- Prefer native `<dialog>` + `showModal()`; when animating close, add `@starting-style` and `transition-behavior: allow-discrete` (the current `:not([open])` keyframe can be skipped once the node is hidden).
- Maintain Catppuccin's contrast pairs: `--text-color` on `--background-pane`, `--cross-dark-text` on lavender/error buttons. Never put lavender text on `--secondary-pane1`.
- Use `rgb(from var(...) r g b / a)` for all translucency so both themes stay synchronized.
- Don't invent new radii, durations, or scale factors. The complete set is: radii `--radius-sm … --radius-pill / 50%`, transitions `--transition-fast / base / slow`, scale `1.05 / 1.08 / 1.1` (hover), `0 / 1` (modal).
- The reset is Josh Comeau's; keep its `box-sizing`, `line-height: 1.5`, media defaults, and `isolate` root.

## 8. Quick checklist

- [ ] All colors from `globals.css` tokens, no literals
- [ ] `text-overflow: ellipsis` + `nowrap` + `min-width: 0` on every name
- [ ] Sidebar at `--sidebar-width`, `overflow: hidden`, expands/collapses on width
- [ ] Hover = `scale(1.05)` + padding + glow, `--transition-base`
- [ ] Modifier classes in `block--state` form, utilities after `|`
- [ ] Type via context classes only, `--base-size` at `0.6875rem`
- [ ] Motion uses transition tokens and stays at or below `--transition-slow`
- [ ] Reduced-motion override present
- [ ] `:focus` styled alongside `:hover`

## 9. Validation

Before shipping, these greps must return zero hits in component styles:

```sh
rg '--base-color|--mantle-color|--crust-color|--blue-color' src/styles
rg 'calc\(var\(--size\)' src/styles
rg 'transition-duration|0\.2s|0\.5s' src/styles
```

The only place `--base-color`-style legacy names may remain is a migration shim, and the only place fixed durations may remain is inside `globals.css`.
