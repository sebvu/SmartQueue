# SmartQueue design guide

A visual language for SmartQueue, distilled from `top-todo-list`.

Read this before touching a screen. It describes a feeling first, then the
mechanics that produce it. The mechanics are firm where consistency is
expensive: **tokens, BEM, motion budget, accessibility**. Everything else is a
strong preference, and the last section explicitly hands you the keys.

**Dark is the primary theme.** Light is a full citizen, not an afterthought.
Every pattern described here must work in both.

## What this is for

SmartQueue is a queue utility, but it should not look like an enterprise
console. It should feel like a place someone built by hand: cinematic, warm,
a little theatrical, and easy to use at a glance on a phone while standing in
line.

The reference project earns its look through contrast: a vivid photographic
backdrop, frosted panels floating over it, compact typography, and small
glowing pills that feel like physical controls. Borrow that composition and
that confidence. Translate the content to queues.

**Success looks like:** a person opens the dashboard and instantly knows their
position and what to do, while still enjoying the screen. **Failure looks
like:** a gray grid of unstyled cards that happens to pass a contrast checker,
or a pile of effects with no hierarchy.

---

## 1. Backdrop and shell

The backdrop is the signature. It is always full-bleed, fixed, and slightly
muted by a blend so text stays readable.

- Copy `light-background.jpg` and `dark-background.jpg` from
  `top-todo-list/src/assets/images/` into `public/backdrops/`. Do not hotlink
  Unsplash.
- Body owns the backdrop in `app/ui/style.css`, swapped per theme:

```css
body {
  background:
    center / cover var(--background-pane)
    url("/backdrops/light-background.jpg");
  background-blend-mode: hard-light;
  background-attachment: fixed;
}

:root[data-theme="dark"] body {
  background-image: url("/backdrops/dark-background.jpg");
}
```

- Credit the artist in a shared footer: “Background images courtesy of
  Johannes Plenio,” linked to `https://unsplash.com/@jplenio`. Credit
  Catppuccin alongside it. Small type, `--overlay1-color`.
- Content sits in an app shell: a collapsible sidebar, a pill header, and a
  scrolling main region. The backdrop must remain visible between and around
  panels, never fully covered by a flat page background.
- `body` becomes the shell frame: padding `0`, min-height `100svh`, no
  centering. Screens own their inner padding so the backdrop reaches every
  edge.
- On narrow screens the backdrop still fills; switch to
  `background-attachment: scroll` below `40rem` to avoid iOS jitter.

## 2. Color

All color comes from `app/ui/globals.css`. Never write a hex, a standalone
`rgb()`, or a named color in a component module. The only `rgb()` allowed is
relative-color syntax wrapping a token for transparency:

```css
background-color: rgb(from var(--background-pane) r g b / 0.85);
```

The reference names map to SmartQueue names like this:

| Reference | SmartQueue | Role |
|---|---|---|
| `--base-color` | `--background-pane` | page and glass base |
| `--mantle-color` | `--secondary-pane1` | raised fields, inner wraps |
| `--crust-color` | `--secondary-pane2` | inset shadow, borders, sidebar foot |
| `--text-color` | `--text-color` | body and headings |
| `--subtext1-color` | `--subtext1-color` | secondary copy |
| `--subtext0-color` | `--subtext0-color` | section headings |
| `--overlay0-color` … `--overlay2-color` | same names | rules, separators, disabled |
| `--surface0-color` … `--surface2-color` | same names | borders, control wells |

Accent roles are semantic. Do not use an accent just because it is pretty:

- `--lavender-color` — primary action, selected queue, joined state.
- `--red-color` — destructive, errors, over-capacity, leave queue.
- `--green-color` — served, success, open and healthy.
- `--yellow-color` — almost ready, medium priority, warning.
- `--blue-color` — waiting, informational, low-emphasis links.
- `--maroon-color` — high priority, closed-by-admin urgency.
- `--mauve-color` — focus rings and secondary emphasis.
- `--peach-color` — the one warm call to action on marketing surfaces.
- `--cross-dark-text` — text on any light accent fill, both themes.
- `--rosewater-color`, `--flamingo-color`, `--pink-color`, `--teal-color`,
  `--sky-color`, `--sapphire-color` — small moments: avatars, tags, charts.

Aim for roughly **60% backdrop and panes, 30% surface and text, 10% accent**.
One primary action per region. Two accents maximum in a card header. Status is
never color alone: pair it with a label, an icon, or a shape.

Good pairs:

- Waiting: `--blue-color` dot + “Waiting” + position number.
- Almost ready: `--yellow-color` dot + “Almost ready” + pulsing ring.
- Served: `--green-color` check + “Served.”
- Closed / full: `--overlay0-color` label + dashed `--surface1-color` border.

## 3. Type

- Display and names: **Arvo Bold** (`--font-display`).
- Interface, numerals, metadata: **Martian Mono SemiExpanded** (`--font-ui`).
- Copy the reference webfonts (`Arvo-Bold.woff2`,
  `MartianMono-SemiExpandedRegular.woff2`) from
  `top-todo-list/src/assets/fonts/` into `app/fonts/` and load them with
  `next/font/local` in `app/layout.tsx`. Expose `--font-display` and
  `--font-ui` on `<html>`. Local files guarantee the exact cut the design
  depends on; remove Inter.
- Body copy stays Martian Mono at small sizes; it is legible and gives the app
  its mechanical charm. Keep paragraphs short.
- Numerals in positions, wait times, and counters use
  `font-variant-numeric: tabular-nums`.
- Size with the context system. Put `--context-rg` (or `sm`, `xs`) as a literal
  class on the screen root and on self-contained regions. Inside a component,
  use `em` so the region scales as a unit. Use `--size-*` only for a fixed
  rhythm such as an icon well.
- Headings use `--context-lg` to `--context-xxl`; body `--context-sm` or
  smaller; metadata `--context-xs`. Do not invent `font-size: 17px`.

## 4. Shape, space, and elevation

- Panels and cards: `--radius-md` (1rem). Controls: `--radius-sm` (0.5rem).
  Header and pills: `--radius-pill`.
- Glass surface: 85% `--background-pane` over the backdrop, plus a deep inset
  shadow in `--secondary-pane2` so the panel looks recessed into the scene:

```css
box-shadow: rgb(from var(--secondary-pane2) r g b / 0.85) 0 0 6px 8px inset;
```

- Actionable elements get an outer glow instead of a drop shadow:
  `box-shadow: 0 0 15px rgb(from var(--text-color) r g b / 0.35)`.
- Depth is layered, never blurry. No generic `0 4px 12px rgba(0,0,0,.3)`.
- Spacing is generous: 1rem inside compact controls, 1.5–2rem inside cards,
  2–3rem between regions. Whitespace is part of the look.
- Nothing is square except dividers. Avatars and icon buttons are circles.

**Add these to `globals.css` once** so modules stop inventing values:

```css
--radius-sm: 0.5rem;
--radius-md: 1rem;
--radius-pill: 500px;
--blur-glass: 8px;
--motion-fast: 200ms;
--motion-slow: 500ms;
--ease-standard: ease-in-out;
--font-display: "Arvo", serif;
--font-ui: "Martian Mono", monospace;
```

## 5. BEM contract (firm)

Every new class name is BEM. CSS Modules hashes names but keeps the readable
parts, so bracket access is mandatory.

- Block: the component or route root, kebab-case — `queue-card`,
  `entry-row`, `admin-dashboard`, `dialog`.
- Element: `block__element` — `queue-card__header`, `entry-row__position`.
- Modifier: `block__element--modifier` for visual state —
  `queue-card--closed`, `entry-row--serving`, `button--destructive`.
- One block per component. Never style a grandchild from another block.
- Behavior hooks are `data-*` and `aria-*`, not extra classes. Toggle visual
  modifiers in React with `styles["entry-row--serving"]`.
- Utility context classes stay literal globals: `--context-sm`, not
  `styles["--context-sm"]`.
- No camelCase, no snake_case, no bare presentational names.

```tsx
<section
  className={`${styles["queue-card"]} ${styles["queue-card--closed"]} --context-sm`}
  data-state="closed"
>
  <header className={styles["queue-card__header"]}>
    <h2 className={styles["queue-card__title"]}>Downtown DMV</h2>
    <span className={styles["queue-card__count"]}>12 in line</span>
  </header>
  <ul className={styles["queue-card__list"]}>
    <li className={styles["entry-row"]}>…</li>
  </ul>
</section>
```

```css
.queue-card {
  border-radius: var(--radius-md);
}
.queue-card--closed {
  opacity: 0.7;
}
.queue-card__title {
  font-family: var(--font-display);
}
.entry-row {
  padding: 1rem 1rem 1rem 4ch;
}
```

Banned: `.cardTitle`, `.QueueCard`, `.queue_card`, `.queueCard__title`,
`.left`, `.wrapper`, `.container`.

## 6. Motion

Motion is quick, shallow, and mechanical. It confirms an interaction; it never
performs.

- Hover/press: `--motion-fast`; hover scales buttons to 1.08 and icon buttons
  to 1.1; press settles to 0.97.
- Sidebar collapse and dialog open/close: `--motion-slow`, scale 0→1 or width
  to zero, `--ease-standard`.
- Dialog backdrop: blur from 0 to `--blur-glass` over `--motion-slow`.
- Lane entrance: 12px rise with opacity, 40ms stagger, capped at six items.
- Animate `transform`, `opacity`, and `filter` only. Never animate layout size
  except the sidebar's deliberate width transition.
- No bounce, spring, parallax, or long ambient loops.
- Always provide an escape hatch:

```css
@media (prefers-reduced-motion: reduce) {
  *, *::before, *::after {
    animation-duration: 0.01ms !important;
    transition-duration: 0.01ms !important;
  }
}
```

## 7. Dashboard composition

This is where the reference grammar matters most.

**Shell.** Narrow sidebar on the left, pill header across the top, main region
below. The sidebar uses a vertical gradient from 60% `--background-pane` to
solid so it melts into the backdrop. It collapses to zero width with the
header's sidebar icon on narrow screens and becomes an overlay sheet.

**Admin dashboard.** A management cockpit that still feels calm.

- Sidebar: queue block. Title with grid icon, list of queues as `queue-chip`
  rows (name, live count, ellipsis), separator, lavender “Add Queue” pill.
- Header: sidebar toggle, theme toggle, current queue name in a
  `--secondary-pane1` inner wrap, lavender “Add Person,” red “Delete Queue.”
  Action buttons hide when no queue is selected.
- Main: horizontally scrolling `queue-lane` cards derived from the reference
  todo card. Each lane has a centered display-font title, an “Add Person”
  pill, and entry rows.
- Entry row: position number in `--font-ui`, initials avatar, name, wait,
  joined time. Left inset bar carries priority (`--maroon-color` high,
  `--yellow-color` medium, `--lavender-color` low). The serving row glows
  green from the right edge, exactly like a checked item.
- Closed lane: 70% opacity, dashed border, “Closed” badge. Full lane: red
  capacity badge. Empty lane: centered “Nobody in line. Enjoy the quiet.”
- Actions on hover/focus, always also reachable by keyboard.

**User dashboard.** Lower density, higher warmth.

- First region is “Your queue”: one wide hero lane with the service name, a
  huge position number, estimated wait, a status badge, and a progress rail of
  dots. Almost-ready gets the yellow pulse.
- Below: open services as compact lanes with wait, line length, and a Join
  pill. A notifications rail sits beside it on wide screens.
- If the user is in no queue, the hero becomes an inviting empty state, not a
  blank card.

**Responsive.** Lanes snap-scroll horizontally with `scroll-snap-type: x
mandatory`; cards take `min(20rem, 82vw)`. Below `40rem`, the sidebar is an
overlay, the header wraps to two rows, and the primary action stays visible.

## 8. Other screens

- **Home:** backdrop brightest here. Giant display headline with a
  red→mauve gradient clipped to text, one peach primary CTA and one quiet
  sign-in link, logo in a glass frame. Keep it to one viewport.
- **Login / register:** centered glass card, Arvo title, fields on
  `--secondary-pane2`, lavender full-width submit, errors in a red-washed
  panel. Inline ✓ / ✖ markers on valid and invalid fields.
- **Join queue:** responsive grid of service lanes. Wait and line count as
  badges; join pill per lane. Closed lanes dim and read “Closed”; full lanes
  show a red “Full” badge and disabled pill.
- **Queue status:** the emotional center. Huge position number, service name,
  “almost ready” yellow glow and ring, progress dots, leave-queue destructive
  button. Announce position changes with `aria-live="polite"`.
- **History:** vertical timeline. Each row has a left status bar, outcome
  badge, service, duration, and mono date. Completed rows use green quietly.
- **Notifications:** same row anatomy as history; unread rows get a lavender
  wash and bold message. “Mark all read” is a quiet text action.
- **Profile:** identity block, then a glass form card. Destructive account
  actions live in a red-bordered “Danger zone” at the bottom.

## 9. Component catalog

- **Primary button:** lavender fill, `--cross-dark-text`, pill radius, 15px
  glow, 1.08 hover. One per region.
- **Destructive button:** red fill, same geometry, glow in `--red-color`.
- **Quiet button:** no fill, `--subtext1-color`, underline or surface wash on
  hover.
- **Icon button:** circular, 44px minimum, icon in `--text-color` or
  `--lavender-color`, scale 1.1 and ring on hover/focus.
- **Badge:** pill, 1px `--surface1-color` border, status dot, label. Never a
  bare colored dot.
- **Entry row:** as in §7. Hover washes `--lavender-color` at 15%.
- **Dialog:** native `<dialog>`, 600px max, 5px `--secondary-pane2` border,
  lavender glow, close icon top-left in red, delete icon top-right in
  lavender. Scale-in, blur backdrop.
- **Empty state:** short headline, one sentence, one action. Never an
  illustration-only void.
- **Toast:** bottom center, glass surface, left status bar, auto-dismiss.
- **Bell:** icon with a lavender count badge, circular hit area.

## 10. Accessibility and performance

- Focus-visible: 2px `--mauve-color` outline, 2px offset, plus the hover glow.
  Never remove an outline without replacing it.
- Body text meets 4.5:1 in both themes. Accent fills always use
  `--cross-dark-text`.
- Touch targets are at least 44×44px.
- Announce position and status changes with `aria-live`; use real buttons and
  links, not clickable `<div>`s.
- Keep headings in order. Use `aria-current="page"` for navigation.
- The backdrop loads eagerly with correct dimensions; it is the LCP element on
  marketing screens. Everything else lazy-loads.
- Cards keep stable dimensions so a live count changing does not shift layout.
- Respect the sample-data fallback documented in `AGENTS.md`; a failed API
  call should still render a designed screen.

## 11. Creative liberty

**This document is a skeleton, not a ceiling.** Where the reference had one
solution, you are expected to find a better one for queues. Invent components,
try a different lane composition, write sharper copy, add a delightful empty
state, or push an accent further than described — as long as the screen still
feels like the same hand built it.

Keep the skeleton intact while you improvise:

1. Tokens only from `globals.css`.
2. BEM names, bracket access, one block per component.
3. The fast/slow motion budget and the reduced-motion escape hatch.
4. Contrast, focus, live regions, and 44px targets.
5. The backdrop visible and the glass-surface grammar.

When you deviate, leave a one-line `/* DEVIATION: why */` above the rule or
mention it in the PR. “It looked better” is a valid reason if the invariants
hold. If a rule genuinely fights the product, change this doc in the same PR.

Things that still count as failure, however creative: flat opaque page
backgrounds, raw hex colors, camelCase classes, five accents in one card,
animation longer than half a second, and any interaction that only works with
a mouse.

## 12. Before you ship

- [ ] Backdrop visible in both themes; footer credit present.
- [ ] All colors are `var(--…)` tokens; no raw values.
- [ ] Every class is BEM and accessed with brackets; utilities are literal.
- [ ] Focus-visible works on every control; tab order is logical.
- [ ] Status is encoded by text or icon as well as color.
- [ ] Motion is 200ms / 500ms and dies under reduced motion.
- [ ] Layout holds at 320px, 768px, and 1440px.
- [ ] Empty, loading, closed, full, and error states all have a design.
- [ ] `npm run lint`, `npx next typegen && npx tsc --noEmit`, and `npm test`
  pass.

Now go make it feel like something.