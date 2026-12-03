# AGENTS.md

SmartQueue is a Next.js 16 App Router / React 19 / TypeScript app backed by SQLite (`better-sqlite3`). There is no CI or pre-commit hook; verify changes locally.

## Commands

- `npm ci` — install dependencies (Node.js >= 20.9).
- `npm run dev` — dev server on `localhost:3000`; `/` 308-redirects to `/home`.
- `npm test` — full Vitest run (`app/**/*.test.ts`). The config forces `SMARTQUEUE_DB=:memory:`, so tests never touch the real database.
- Single test file: `npx vitest run app/lib/server/database.test.ts`; add `-t "test name"` for one case.
- `npx tsc --noEmit` — typecheck (there is no npm script).
- `npm run lint`, `npm run build` — lint and production build.
- Suggested order: `npx tsc --noEmit` → targeted tests → `npm test` → `npm run build`.
- `npm run lint` currently fails on two pre-existing findings outside most UI work: `app/lib/QueueContext.tsx:73` (error) and `app/api/getQueues/route.ts:4` (warning). Check whether they are pre-existing before chasing them.

## Setup and database

- The SQLite file is `data/smartqueue.db` (gitignored). It is created and seeded from `app/lib/server/mockData.ts` on first database access; delete `data/smartqueue.db*` to reset dev data.
- Override the location with `SMARTQUEUE_DB`. Tests set it to `:memory:` and use `resetStore()` in `beforeEach`.
- Seeded accounts with `GENERAL` auth use password `password123` (for example `owner@example.com`, `admin@example.com`, `sam@example.com`). Seeded `GOOGLE`/`APPLE` accounts have no password.
- `docs/schema.sql` must match `SCHEMA_SQL` in `app/lib/server/schema.ts`; a test compares them. Edit `schema.ts`, then copy the file.

## Architecture

- Server code lives in `app/lib/server/` (services, `repo.ts`, SQLite). Routes in `app/api/**` are thin wrappers using `handle()`, which produces the shared envelope `{ data }` or `{ error: { code, message, fields? } }`.
- Auth uses the HttpOnly `sq_session` cookie; tests use `Authorization: Bearer <token>`. Access helpers are `requireUser`, `requireQueueAdmin`, and `requireOrgOwner`.
- Dynamic route context params are promises (`{ params: Promise<...> }`); `await ctx.params`.
- Browser calls use `apiRequest` from `app/lib/api.ts` so the status and server message survive. `apiGet`/`apiSend` collapse failures to `null`/`false` and remain only in the legacy `NotificationContext`.
- Admin mutations for create/edit/entries/serve-next/remove are wired to endpoints that are not implemented yet: `POST /api/queues`, `PATCH /api/queues/:queueId`, and the `entries` / `serve-next` routes. The legacy `api/addQueue`, `api/editQueue`, `api/serveUser`, and `api/getQueues` handlers still exist and are partly used.
- UI routes are `app/<route>/page.tsx`; shared layout/providers/components are in `app/ui/`. API route handlers are imported directly by tests.

## Project rules

- Read `PROMPT.md` (project constitution), `PROGRESS-LOGIC.md` (backlog; blocked items explain missing backend), and `HANDOFF.md` (latest state) before feature work.
- `PROMPT.md` declares `app/lib/**`, `app/api/**`, the registration auth/validation files, `*.test.ts`, `docs/*.md`, and `docs/schema.sql` READ-ONLY. Confirm scope before editing them.
- Never edit, stage, or commit `agent.sh`.
- Styles are CSS Modules with kebab-case BEM (`block__element--modifier`). Use semantic tokens from `app/ui/globals.css` (Latte default, Macchiato via `:root[data-theme="dark"]`), not hard-coded colors or font sizes, and reuse `app/ui/blocks.css`.
- Do not delete `app/ui/style.css`. Keep one `<h1>` per page, real labels, `aria-hidden` on decorative SVGs, and `prefers-reduced-motion` support.
- Commit only touched files plus progress docs; never `git add -A`.

<!-- BEGIN:nextjs-agent-rules -->

# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
