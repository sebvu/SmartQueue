# Phase 0 — Shell fixes and the sample-data flash: Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make the shell's collapse animation smooth, keep the footer at the viewport bottom, and stop any screen painting sample rows while its real data is loading.

**Architecture:** Two CSS fixes in the shell (`sidebar.module.css`, `style.css` + `app/layout.tsx`) and a `loading → ready → sample` state machine in the two screens that fetch their own lists. The snapshot-carried screens are converted in phase 1 and are out of scope here.

**Tech Stack:** Next.js 16 App Router, React 19, CSS Modules, Vitest, Playwright (already at `/tmp/opencode/pw`).

**Spec:** `/home/Jester/.plannotator/plans/session-guard-organizations-an-2026-12-04-approved.md` — section "Shell fixes and the sample-data flash".

## Global Constraints

- Styling only, plus the two state machines. Do not change API code, data flow, or copy that the spec does not name.
- BEM class names, bracket access (`styles["block__element"]`), tokens from `globals.css` instead of hard-coded values.
- Interactive targets stay at 44px minimum; existing focus ring recipe (`2px solid var(--mauve-color)`, `outline-offset: 2px`).
- `prefers-reduced-motion` must leave no animation, including skeleton shimmer.
- Keep the sample-data fallback: it moves to the error state, it is not deleted (`AGENTS.md`).
- Verification order per task: `npx next typegen` → `npx tsc --noEmit` → targeted test → `npm run lint`. Lint baseline is 5 errors, 10 warnings.
- Commit after each task.
- Never claim a visual fix without a screenshot from the built page.

## Review Focus

- Collapse the sidebar on a short viewport while scrolled, then navigate: content must not stay clipped, faded, or invisible, and the toggle must stay focusable.
- A nearly empty page (empty history, one notification): the footer must rest at the viewport bottom, not float mid-screen, and must never overlap content on a long page.
- A genuinely failed request: sample rows appear with the "Showing sample data" note, the heading counts stay right, and nothing jumps when they replace the skeleton.
- Keyboard focus while a skeleton is visible, then when rows arrive: focus must not land on a removed node.
- Reduced motion: no shimmer, and collapse/footer checks still pass.

---

### Task 1: Animate the desktop sidebar collapse

**Files:**
- Modify: `app/ui/sidebar/sidebar.module.css:107-113` (the `min-width: 40.01rem` block)
- Modify: `app/ui/app-shell/app-shell.module.css:41-46` (desktop collapsed block)

**Interfaces:**
- Consumes: existing `.sidebar`, `.sidebar--collapsed`, `.app-shell--collapsed` class contract; `--motion-slow`, `--ease-standard` tokens.
- Produces: nothing importable; later tasks keep the class names unchanged.

- [ ] **Step 1: Add the transition to the base panel**

In `sidebar.module.css`, add to `.sidebar` (after `overflow: hidden;`):

```css
transition:
  padding var(--motion-slow) var(--ease-standard),
  opacity var(--motion-fast) var(--ease-standard),
  visibility 0s;
```

- [ ] **Step 2: Make the collapsed state animate instead of snapping**

Replace the desktop block so the panel stays painted for the full motion and slides out:

```css
@media (min-width: 40.01rem) {
  .sidebar--collapsed {
    padding-inline: 0;
    opacity: 0;
    visibility: hidden;
    transform: translateX(-0.5rem);

    transition:
      padding var(--motion-slow) var(--ease-standard),
      opacity var(--motion-fast) var(--ease-standard),
      transform var(--motion-fast) var(--ease-standard),
      visibility 0s linear var(--motion-slow);
  }
}
```

- [ ] **Step 3: Clip for the whole motion, not only when collapsed**

In `app-shell.module.css`, delete the desktop-only `overflow: hidden` rule and add `overflow: hidden;` to `.app-shell__sidebar` itself, keeping `min-width: 0`.

- [ ] **Step 4: Verify in the browser**

Run the dev server and, with Playwright, at 1440 wide:

```js
const sidebar = page.locator("#app-sidebar");
const before = await sidebar.evaluate((n) => getComputedStyle(n).transitionProperty);
// before must contain "opacity" and "padding"
await page.getByRole("button", { name: /hide|collapse/i }).click();
await page.waitForTimeout(120);
const mid = await sidebar.evaluate((n) => ({
  opacity: getComputedStyle(n).opacity,
  visibility: getComputedStyle(n).visibility,
}));
// mid.visibility must still be "visible" and mid.opacity strictly between 0 and 1
```

Expected: the mid-transition sample shows a partially transparent, still-visible panel. At 320 the sheet behaves as before.

- [ ] **Step 5: Check reduced motion**

Playwright with `reducedMotion: "reduce"`: after the click, `opacity` is `0` and `visibility` is `hidden` within one frame.

- [ ] **Step 6: Commit**

```bash
git add app/ui/sidebar/sidebar.module.css app/ui/app-shell/app-shell.module.css
git commit -m "fix(ui): animate the sidebar collapse"
```

---

### Task 2: Keep the footer at the viewport bottom

**Files:**
- Modify: `app/layout.tsx:31-38`
- Modify: `app/ui/style.css:26-31`

**Interfaces:**
- Consumes: existing `#app-root` flex column and `<Footer />` sibling.
- Produces: `.app-root__content` wrapper that every page root lives inside; later layouts (phase 1) render inside it.

- [ ] **Step 1: Wrap the content region**

In `app/layout.tsx`, wrap the providers and children in a div:

```tsx
<div id="app-root">
  <div className="app-root__content">
    <NotificationProvider>
      <QueueProvider>{children}</QueueProvider>
      <Toast />
    </NotificationProvider>
  </div>
  <Footer />
</div>
```

- [ ] **Step 2: Grow the content, not the footer**

In `style.css`, after the `#app-root` rule:

```css
.app-root__content {
  display: flex;
  flex: 1;
  flex-direction: column;
  min-height: 0;
}

.app-root__content > * {
  flex: 1;
}
```

- [ ] **Step 3: Verify on an empty page**

Load `/history` at 1440×900 as a user with no history (`owner@example.com` has an active entry only). Measure:

```js
const box = await page.locator("footer").boundingBox();
const vh = page.viewportSize().height;
// Math.ceil(box.y + box.height) must be within 2px of vh
```

Expected: footer bottom equals the viewport height. Repeat at 320×640.

- [ ] **Step 4: Verify it does not overlap on a long page**

Load `/notifications` as `sam@example.com` at 320 and 1440; scroll to the bottom; the last notification row is fully visible above the footer.

- [ ] **Step 5: Commit**

```bash
git add app/layout.tsx app/ui/style.css
git commit -m "fix(ui): keep the footer at the viewport bottom"
```

---

### Task 3: Add the skeleton primitive

**Files:**
- Modify: `app/ui/style.css` (append after `.sr-only`)
- Create: `app/ui/Skeleton.tsx`
- Create: `app/ui/skeleton/skeleton.module.css`

**Interfaces:**
- Produces: `Skeleton` component — `({ rows, label, block }: { rows: number; label: string; block: string })`, rendering a `role="status"` text node (`label`, visually hidden) plus `rows` aria-hidden blocks using `block` as the extra class.

- [ ] **Step 1: Add the shared shimmer class**

In `style.css`:

```css
.skeleton {
  display: block;
  background: linear-gradient(
    90deg,
    rgb(from var(--surface0-color) r g b / 0.5) 25%,
    rgb(from var(--surface1-color) r g b / 0.75) 37%,
    rgb(from var(--surface0-color) r g b / 0.5) 63%
  );
  background-size: 400% 100%;
  border-radius: var(--radius-sm);
  animation: skeleton-sweep 1.4s ease-in-out infinite;
}

@keyframes skeleton-sweep {
  from { background-position: 100% 0; }
  to   { background-position: 0 0; }
}
```

- [ ] **Step 2: Write the component**

`app/ui/Skeleton.tsx`:

```tsx
import styles from "./skeleton/skeleton.module.css";

type Props = { rows: number; label: string; block: string };

export default function Skeleton({ rows, label, block }: Props) {
  return (
    <div className={styles["skeleton-group"]} role="status" aria-live="polite">
      <span className="sr-only">{label}</span>
      {Array.from({ length: rows }, (_, i) => (
        <span key={i} aria-hidden="true" className={`skeleton ${block}`} />
      ))}
    </div>
  );
}
```

`app/ui/skeleton/skeleton.module.css` keeps only layout:

```css
.skeleton-group {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
}
```

- [ ] **Step 3: Verify reduced motion**

The global reduced-motion block already zeroes `animation-duration`; confirm with Playwright `reducedMotion: "reduce"` that `getComputedStyle(...).animationDuration` is `0.01ms` on a mounted `.skeleton`.

- [ ] **Step 4: Commit**

```bash
git add app/ui/style.css app/ui/Skeleton.tsx app/ui/skeleton/skeleton.module.css
git commit -m "feat(ui): add a skeleton primitive"
```

---

### Task 4: History loads into a skeleton, sample only on failure

**Files:**
- Modify: `app/history/page.tsx:34-44, 55-70, 88-115`
- Modify: `app/ui/history/history.module.css`

**Interfaces:**
- Consumes: `Skeleton` from Task 3.
- Produces: nothing importable.

- [ ] **Step 1: Replace the initial mock state with a state machine**

```tsx
type LoadState = "loading" | "ready" | "sample";
const [history, setHistory] = useState<HistoryItem[]>([]);
const [load, setLoad] = useState<LoadState>("loading");

useEffect(() => {
  let cancelled = false;
  apiGet<ApiHistoryItem[]>("/api/me/history").then((data) => {
    if (cancelled) return;
    if (data) {
      setHistory(data.map(toHistoryItem));
      setLoad("ready");
    } else {
      setHistory(mockHistory);
      setLoad("sample");
    }
  });
  return () => {
    cancelled = true;
  };
}, []);
```

- [ ] **Step 2: Render the skeleton instead of rows while loading**

While `load === "loading"`, render `<Skeleton rows={4} label="Loading your history" block={styles["history__skeleton"]} />` in place of the list, and make the summary line read `Loading visits` rather than a count. Add to `history.module.css`:

```css
.history__skeleton {
  min-height: 4.5rem;
  border-radius: var(--radius-md);
}

.history__notice {
  margin-top: var(--size-md);
  color: var(--subtext0-color);
  font-size: var(--size-xs);
}
```

- [ ] **Step 3: Show the sample note only in the sample state**

Below the list when `load === "sample"`:

```tsx
<p className={styles["history__notice"]} role="status">
  Showing sample data because your history could not load.
</p>
```

- [ ] **Step 4: Verify**

At 1440 as `owner@example.com` with network throttled to Slow 3G, screenshot at 150 ms: skeleton rows, summary says "Loading visits", no sample service names. After load: the empty state, no note. Then block `/api/me/history` (Playwright route abort) and reload: sample rows plus the note.

- [ ] **Step 5: Commit**

```bash
git add app/history/page.tsx app/ui/history/history.module.css
git commit -m "fix(history): load into a skeleton, fall back to sample data only on error"
```

---

### Task 5: Notifications expose loading and error separately

**Files:**
- Modify: `app/lib/NotificationContext.tsx:29-50, 30-60`
- Modify: `app/notifications/page.tsx:50-80, 140-190`
- Modify: `app/ui/notifications/notifications.module.css`

**Interfaces:**
- Consumes: `Skeleton` from Task 3.
- Produces: `useNotifications()` gains `status: "loading" | "ready" | "sample"`. Phase 1 and the bell rely on this field.

- [ ] **Step 1: Add status to the context**

```tsx
type NotificationStatus = "loading" | "ready" | "sample";

type NotificationContextValue = {
  notifications: AppNotification[];
  status: NotificationStatus;
  unreadCount: number;
  // …unchanged members
};
```

Initialise `notifications` to `[]` and `status` to `"loading"`; in the existing fetch, set `"ready"` on data and `mockNotifications` + `"sample"` on null. Add `status` to the context value and the `useMemo` dependency list that builds it.

- [ ] **Step 2: Render the skeleton on the page**

While `status === "loading"`, render `<Skeleton rows={5} label="Loading your notifications" block={styles["notifications__skeleton"]} />` instead of the list, and the summary reads "Loading". Add `min-height: 5.5rem; border-radius: var(--radius-md);` for `.notifications__skeleton`, plus a `.notifications__notice` rule matching the history notice.

- [ ] **Step 3: Sample note**

When `status === "sample"`, render `Showing sample data because your notifications could not load.` in the notice paragraph, after the list.

- [ ] **Step 4: Verify**

Same three checks as Task 4 on `/notifications`: throttled load shows five skeleton rows and "Loading", settled load shows rows with no note, aborted request shows the note over sample rows.

- [ ] **Step 5: Commit**

```bash
git add app/lib/NotificationContext.tsx app/notifications/page.tsx app/ui/notifications/notifications.module.css
git commit -m "fix(notifications): distinguish loading from the sample fallback"
```

---

### Task 6: Full phase gate

- [ ] **Step 1: Typecheck, lint, tests**

Run `npx next typegen && npx tsc --noEmit && npm test && npm run lint`. Expected: clean, 100 passing, 5 errors / 10 warnings.

- [ ] **Step 2: Screenshot sweep**

Both themes at 320/768/1440 for `/history`, `/notifications`, and `/user-dashboard`; sidebar closed and open. No horizontal overflow; footer at the bottom on the short pages.

- [ ] **Step 3: Commit any fixes, then report**

```bash
git log --oneline -6
```