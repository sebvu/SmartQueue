# AGENTS.md

SmartQueue is a Next.js 16 App Router / React 19 / TypeScript project backed by SQLite (`better-sqlite3`). There is no CI or pre-commit hook; verify changes locally.

## Commands

- `npm ci` — install dependencies (Node.js >= 20.9).
- `npm run dev` — dev server on `localhost:3000`; `/` permanently redirects to `/home`.
- `npm test` — all Vitest tests (`app/**/*.test.ts`), using an in-memory database.
- Single test: `npx vitest run app/lib/server/database.test.ts`; add `-t "case name"` for one case.
- `npx next typegen && npx tsc --noEmit` — typecheck. Generated route types (`LayoutProps`, page props) are required; run typegen after deleting `.next` or changing routes.
- `npm run lint`; `npm run build`.
- Suggested order: typegen → typecheck → targeted test → full test → lint/build.
- Lint has three pre-existing errors (an unescaped apostrophe in `login.tsx`, two `react-hooks/set-state-in-effect` reports in `admin-dashboard/page-client.tsx`) plus two warnings (`page.tsx` unused `Image`/`styles`). Do not treat them as new regressions.

## Database

- The data layer is async `@libsql/client` behind a sync-shaped adapter in `db.ts`. **Always `await`** repo/service calls; a missing `await` compiles and silently skips the write.
- Connection order: `SMARTQUEUE_DB` → `TURSO_DATABASE_URL`/`TURSO_AUTH_TOKEN` → local `data/smartqueue.db`. Production (Vercel) uses Turso because its filesystem is read-only.
- `data/smartqueue.db` is gitignored and seeded from `app/lib/server/mockData.ts` on first access. Delete `data/smartqueue.db*` to reset.
- Vitest sets `SMARTQUEUE_DB=:memory:`; call `await resetStore()` in an async `beforeEach`.
- SQL belongs in `app/lib/server/repo.ts`; routes and services never write SQL. Use `await db.transaction(async () => { ... })` for multi-table changes and `generateId()` for UUIDs. Turso may not enforce foreign-key cascades, so delete child rows explicitly.
- `app/lib/server/schema.ts` is the schema source; `docs/schema.sql` must stay equal to it (a test compares them after normalizing line endings).
- Seeded GENERAL accounts use password `password123` (for example `owner@example.com`, `sam@example.com`); seeded GOOGLE/APPLE accounts have no password.

## Backend

- Routes live in `app/api/**` and stay thin; logic goes in `app/lib/server/*.ts` so it can be unit tested.
- Wrap handlers in `handle()`. Success is `{ data }` via `ok()`/`created()`; failures are `{ error: { code, message, fields? } }` via `ApiError`.
- Read bodies with `readJson()` and validate with `parseBody(..., rules)` from `validation.ts`.
- Auth helpers: `requireUser`, `requireQueueAdmin`, `requireOrgOwner`. Tokens come from the `sq_session` cookie or `Authorization: Bearer`. Never return a `User` directly; use `toPublicUser()`.
- Dynamic route params are a Promise: type context as `{ params: Promise<{ ... }> }` and `await ctx.params`.
- `@libsql/client` and its `libsql` binding are native-adjacent; keep both in `serverExternalPackages` in `next.config.ts`.
- Assistant server logic lives in `app/lib/server/assistant/` behind `queueAssistant.ts`; any Gemini failure must return `null` and fall back to `assistant/fallback.ts`, never throw to the route.

## Frontend and data shapes

- Routes are `app/<route>/page.tsx`; client components need `"use client"`.
- Server models (`app/lib/server/types.ts`) use `queueId`/`entryId`; UI models (`app/lib/types.ts`) use `id`. Translate only with `app/lib/apiMappers.ts`.
- The UI intentionally falls back to sample data (`app/lib/mockData.ts`) when an API call fails. Do not remove that behavior without checking the screens. `app/lib/server/mockData.ts` is the separate database seed.
- Use `apiRequest` when a screen needs the status/message; `apiGet`/`apiSend` collapse failures to `null`/`false`.
- Requests are same-origin and auth is cookie-based, so use `credentials: "same-origin"`.

## Legacy routes

- Older routes (`app/api/getQueues`, `getSingleQueue`, `addQueue`, `editQueue`, `serveUser`, `userQueue`, `userAuth`) return raw JSON with `{ error: "..." }`, not the `{ data }` envelope. `admin-dashboard` still calls them with relative paths such as `fetch("api/userQueue")`.
- New work should use `/api/queues`, `/api/auth/*`, and `/api/me/*`; read `docs/API.md` first.

## Styling

- Global CSS (`reset.css`, `globals.css`, `style.css`) is imported once in `app/layout.tsx`.
- Route styles are CSS Modules under `app/ui/<route>/<route>.module.css` with kebab-case BEM names; use size/color/radius tokens from `globals.css` instead of hard-coded values.

## Repo state

- `/` redirects to `/home`; `app/page.tsx` is an unused placeholder and imports the missing `page.module.css` without using it.
- `app/profile/page.tsx` fetches during render, so `npm run build` logs `ERR_INVALID_URL` while still succeeding.
- This checkout is `important/ui-refactor`. The unmerged `feat/logic-ui-overhaul` branch has newer UI work and extra workflow docs (`PROMPT.md`, `STYLE_GUIDE.md`, `UI-PROGRESS.md`, `HANDOFF.md`); read those when working there.

<!-- BEGIN:nextjs-agent-rules -->

# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
