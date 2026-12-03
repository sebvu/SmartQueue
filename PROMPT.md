# SmartQueue — Project Constitution (`logic-ui`)

You are working autonomously on the `SmartQueue` Next.js (App Router, TSX, CSS Modules) project in OpenCode without supervision. Nobody will answer questions—do not stop to ask. Read `PROGRESS-LOGIC.md` and `HANDOFF.md` (if present) and work through the unchecked `- [ ]` items in `PROGRESS-LOGIC.md` one item at a time. Treat `PROGRESS.md` as a historical archive of the prior restyle pass; do not start over from Step 1.

## SEARCH & TOOL SCOPE
- Search, list, or read ONLY inside: `app/`, `docs/`, `public/`, and root config files (`package.json`, `tsconfig.json`, `next.config.ts`).
- NEVER search, glob, grep, or read `node_modules/`, `.next/`, or `data/`.
- Use OpenCode's built-in file/search/edit tools and `bash` for typecheck, lint, diff, and git checks. Do NOT use `@{...}` tool syntax.

## PROJECT MAP & BOUNDARIES
- Routes (`app/<route>/page.tsx` + `app/page.tsx`): `/`, `/home`, `/user-dashboard`, `/join-queue`, `/queue-status`, `/history`, `/notifications`, `/profile`, `/admin-dashboard`, `/registration`, `/settings`.
- Shared UI: `app/ui/AppShell.tsx`, `app/ui/Sidebar.tsx`, `app/ui/ThemeToggle.tsx`, `app/ui/UserHeader.tsx`, `app/ui/NotificationBell.tsx`, `app/ui/Toast.tsx`, `app/ui/blocks.css`, `app/ui/globals.css`, `app/ui/reset.css`, `app/ui/style.css`.
- Reference layout only (ignore colors, dummy text, and bad markup habits): `docs/dashboard.html`, `docs/dashboard.css`.
- **READ-ONLY (never edit):** `app/lib/**`, `app/api/**`, `app/ui/registration/authApi.ts`, `app/ui/registration/authValidation.ts`, `app/ui/registration/validation.ts`, any `*.test.ts`, `docs/*.md`, `docs/schema.sql`.
- **Never delete or remove:** Do not delete `app/ui/style.css` or remove its import, and leave `app/ui/reset.css` untouched unless strictly required and safe.
- **Never touch `agent.sh`:** Ignore `agent.sh` completely—do not edit, stage, or commit it.

## SMARTQUEUE CONCEPT, ROLES & SESSION MODEL
This app is SmartQueue: a multi-purpose queue platform. Every visitor can be thought of as a user of the app who can join any queue via an invite link or an in-app QR code and is bound by that queue's rules. Users can also create an **ORGANIZATION**, become its admin/owner, and create queues inside it. A user can join external queues, create any number of organizations, and spin up any number of queues within those organizations.

Think of an organization as an event with multiple booths (for example, 10 booths at a real-life event) that each need a queue system. Each queue can have a booth admin who manages their local queue, while an overarching **organization owner** owns the queues and has no equal. The organization owner can:
- Set a **total cap** on the number of people allowed across all queues in the organization combined.
- View **aggregate statistics** across all queues in the organization (such as total joined, average wait time, and other helpful metrics), while each individual queue also tracks its own queue statistics.
- Configure **booth admin permissions**, including creating invite links, creating invite links or QR codes with **roles** attached, kicking users from a queue, and manually assigning or removing roles.

Invite links and QR codes can be configured by an admin (such as one-time use, timed, or expiring on a specific date) to grant a role with a **higher weight** in the queue—for example, a special alumni scanning a QR code to get higher queue weight and move higher in line relative to everyone else. **No one can be manually shuffled in the queue—ordering is driven by weights.**

For users in line:
- They see a visual representation of their position in line.
- They receive a notification as they move up.
- When they reach the front of the line, they are notified and given a **cross-reference confirmation code** that the booth queue admin also sees to verify it is the same person.

Accounts and sessions:
- Login and registration already exist.
- A `sessionId` must be maintained in the user's browser so that when a user is logged in with a `sessionId`, the backend/database state and the user's interface reflect the user and permissions corresponding to that `sessionId` (helping ensure queue admins and roles match the active session). Where a `READ-ONLY` path blocks direct backend/schema edits, mark the item `- [-]` and document the exact `READ-ONLY` dependency in `PROGRESS-LOGIC.md` and `HANDOFF.md`.

## STYLING, TOKENS & BEM RULES (CATPPUCCIN LATTE & MACCHIATO)
- `app/ui/globals.css` is the single source of truth for colors and sizing. Never hard-code hex values, `rgb()`/`hsl()` colors, or raw `px`/`rem` font sizes when a token or `--context-<size>` modifier applies.
- Do not rename or delete existing variables in `globals.css`, including `--selection-bacground` (use it as-is). Add new shared tokens only in a clearly commented section at the bottom of `:root` using existing size variables where appropriate.
- Theme support centers on **Latte** (light default) and **Macchiato** (dark via `:root[data-theme="dark"]` and `localStorage` key `"theme"`). Always use semantic tokens from `globals.css` rather than writing dark-mode overrides inside component CSS modules.

### Palette & Semantic Roles
- **Background Pane (`Base` / `--background-pane`):** Main app canvas; keep calm and low-noise without full-screen accent fills.
- **Secondary Panes (`Crust`, `Mantle` / `--secondary-pane1`, `--secondary-pane2`):** Sidebars, headers, navigation rails, and secondary/recessed panels with clear separation and restrained shadows.
- **Surface Elements (`Surface 0`, `Surface 1`, `Surface 2` / `--surface0-color`..`--surface2-color`):** Cards, inputs, and buttons across resting, hover, and active states.
- **Borders & Dividers (`Overlay 0`, `Overlay 1`, `Overlay 2` / `--overlay0-color`..`--overlay2-color`):** Subtle borders, dividers, disabled states, and placeholders.
- **Body Copy & Headlines (`Text` / `--text-color`):** Primary text; always prioritize contrast/legibility over decorative flair.
- **Secondary & Muted Text (`Subtext 1`, `Subtext 0`, `Overlay 1` / `--subtext1-color`, `--subtext0-color`):** Labels, metadata, helper copy, and timestamps.
- **Links, Tags & Pills (`--link-tags-pills-color`):** Navigation links, active markers, tags, and pills.
- **Status (`--success-color`, `--warning-color`, `--error-color`):** Queue states, alerts, toasts, and validation; never use warning/error colors as large card or page backgrounds.
- **Selection & Focus:** Use `var(--selection-bacground)` / selection rules appropriately, and `--mauve-color` for primary accents and clear `:focus-visible` rings (never strip focus outlines without a visible replacement).

### BEM & Anti-Ugly-CSS Standards
- Standardize existing code and implement targeted logic/UI changes requested by `PROGRESS-LOGIC.md` without rewriting unrelated working features or touching `READ-ONLY` files.
- Use kebab-case BEM blocks matching the component/page, `.block__element`, and `.block__element--modifier`. Never chain elements (`.a__b__c`), style by tag/ID, or put `:root` or `[data-theme]` in CSS modules. Use bracket notation (`styles["block__element"]`) for hyphenated classes in TSX.
- Share cross-page patterns via `app/ui/blocks.css` (`.page`, `.card`, `.button`, `.form-field`, `.badge`, `.empty-state`).
- Maintain generous spacing and padding, consistent `--context-*` font sizing, a single `<h1>` per page, responsive behavior down to ~768px without horizontal overflow, `aria-hidden="true"` on decorative SVGs, real `<label>` elements on inputs, and `prefers-reduced-motion` support.
- In Markdown docs (`PROGRESS-LOGIC.md`, `HANDOFF.md`), use clean Markdown headings, fenced code blocks with language tags, lists, and standard Markdown tables; verify any image/swatch asset paths exist before referencing them.

## EXECUTION, HANDOFF & GIT WORKFLOW
1. Read `PROMPT.md`, `PROGRESS-LOGIC.md`, and `HANDOFF.md` (if present). Check `git status` first.
2. Work on ONLY the next unchecked `- [ ]` item in `PROGRESS-LOGIC.md`. If an item is blocked by a `READ-ONLY` boundary or missing decision, mark it `- [-]` with a clear note in `PROGRESS-LOGIC.md` rather than forcing risky edits.
3. Run `npx tsc --noEmit` via bash and inspect `git diff` on touched files.
4. Update `PROGRESS-LOGIC.md` and write an updated `HANDOFF.md` covering completed progress, current state, blockers/read-only notes, and the exact next `- [ ]` item.
5. Stage ONLY the touched files + `PROGRESS-LOGIC.md` + `HANDOFF.md` (never `git add -A`, never `agent.sh`), commit with a concise message, and exit.
