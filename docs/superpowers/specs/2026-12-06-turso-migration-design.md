# Turso migration — design

Date: 2026-12-06

## Intent

The app is deployed on Vercel and login fails with `500 Something went wrong on the server.`
Vercel functions have a read-only filesystem except a per-instance, ephemeral `/tmp`, and
`better-sqlite3` needs a persistent local file. Moves the database to Turso (libSQL) so data
persists across cold starts and is shared by every function instance, while staying on Vercel
at zero cost.

## Goals

- Login and every other DB route work on the deployed Vercel build.
- Accounts, queues, entries, notifications, sessions, and reports survive cold starts and are
  shared between instances.
- Local development and the whole Vitest suite keep working with no Turso account.
- Small blast radius per file: the SQL dialect does not change.

## Non-goals

- Moving off Vercel.
- Scaling past a class project.
- Changing routes, response shapes, UI models, or validation.
- Data migration from a previous deployment (Vercel has persisted nothing).

## Anti-goals

- A `/tmp` database that silently loses writes.
- Whole-file snapshotting to Blob with last-writer-wins.
- Rewriting SQL for Postgres.
- A sync facade over an async client (workers/Atomics).

## Constraints

- `@libsql/client` is async; `better-sqlite3` is sync. Every DB call site becomes `await`.
- Every query stays in `repo.ts` (plus the existing raw-query files); no SQL in routes.
- Tests keep using an in-memory database via `SMARTQUEUE_DB=":memory:"`.
- `docs/schema.sql` must keep matching `SCHEMA_SQL` (existing test).
- `better-sqlite3` is removed; `@libsql/client` (and its `libsql` native package) stay in
  `serverExternalPackages`.
- Turso free tier: 5 GB, 500M reads, 10M writes, no card necessary for a class project.

## Approaches considered

1. **`/tmp` only** — 10 lines, but data dies on cold start and instances diverge. Rejected as
   the end state (kept as an optional stopgap).
2. **Vercel Blob snapshot** — keeps SQLite, but the whole file is uploaded per write; two
   instances clobber each other and sessions need stateless cookies. Rejected.
3. **Turso (chosen)** — durable hosted libSQL, SQLite dialect, free, ~3 dashboard clicks.
4. **Neon/Postgres** — durable but needs async *and* a dialect/SQL rewrite of all 56 repo
   functions. More risk for the same outcome.
5. **Fly.io/Render volume** — least code, but leaves Vercel and needs a card.

## Design

### Client and adapter (`app/lib/server/db.ts`)

`getDb()` keeps returning a handle so existing call shape `getDb().prepare(sql).get(...)`
survives; only `await` is added at call sites.

```ts
export type Row = Record<string, unknown>;
export type RunResult = { changes: number; lastInsertRowid: number };
export type Statement = {
  get(...args: unknown[]): Promise<Row | undefined>;
  all(...args: unknown[]): Promise<Row[]>;
  run(...args: unknown[]): Promise<RunResult>;
};
export type Db = {
  prepare(sql: string): Statement;
  exec(sql: string): Promise<void>;   // splits on ; and batches
  pragma(sql: string): Promise<void>;
  transaction<T>(fn: () => Promise<T> | T): Promise<T>;
};
```

- The adapter's methods resolve the active executor at call time. An `AsyncLocalStorage<Exec>`
  holds the open transaction; `transaction()` runs `fn` inside `AsyncLocalStorage.run`, commits
  on resolve, rolls back on throw. Nested `transaction()` calls join the outer one.
  Because resolution happens per call, closures that captured the root handle before the
  transaction also join it — services called inside a transaction need no signature change.
- A promise-of-client is cached on `globalThis`; `init` (pragmas, schema, migrate, seed) runs
  once behind a `ready()` promise. An `initializing` counter makes adapter calls use the raw
  client during init, so init cannot deadlock on `ready()`.

### Connection selection

1. `SMARTQUEUE_DB` — `:memory:` or `file:` used verbatim, any other value becomes `file:<abs>`.
2. `TURSO_DATABASE_URL` + `TURSO_AUTH_TOKEN` — used as-is for the `libsql://` endpoint.
3. Otherwise `file:<cwd>/data/smartqueue.db`, with the directory created (local dev only).

For remote URLs the client is dynamically imported from `@libsql/client/web` (pure JS, no native
module on Vercel). File URLs use `@libsql/client` (native). `PRAGMA journal_mode = WAL` only runs
for file URLs. `PRAGMA foreign_keys = ON` always.

### Schema execution

`SCHEMA_SQL` stays byte-identical for the `docs/schema.sql` test. A new
`schemaStatements()` in `schema.ts` splits it on `;`, trims, and drops blanks, so it can be
passed to `batch()`.

### Async conversion

`repo.ts` → `async`; every call awaited; `.run(...).changes` → `(await ...run(...)).changes`.
`repo` helpers that read roles (`toEntry`) become async and are awaited with `Promise.all`.
Services, `access.ts`, `auth.ts`, `pageAuth.ts`, `reportQueries.ts`, `joinLinkService.ts`,
`registerService.ts`, `sessionService.ts`, `queueAssistant.ts` and all 36 routes become async
where they touch the DB. Server components (`(app)/layout.tsx` and the pages calling
`ensureSession`/`getUserFromCookies`) await them.

The 10 `db.transaction(fn)()` blocks become `await db.transaction(fn)`.

### Tests

`:memory:` per suite. `resetStore()` becomes async; every `beforeEach` awaits it. Raw
`getDb().prepare(...)` calls gain `await`. Throw assertions become
`await expect(run(...)).rejects.toThrow(...)`. `database.test.ts` swaps its direct
`better-sqlite3` client for two `@libsql/client` clients on a temp file.

### Deployment

- `TURSO_DATABASE_URL` and `TURSO_AUTH_TOKEN` set in Vercel for Production and Preview;
  also in local `.env.local` for the final live smoke.
- Database created through the Vercel Marketplace Turso integration, which injects the vars.
- `SMARTQUEUE_DB` stays unset on Vercel.
- Deployment Protection is disabled so the class can reach the URL.
- `.env.example` documents all three variables.

## What is left to the builder

Nothing architectural. Task boundaries, exact file lists, and verification commands are in the
plan.

## Risks

- Missed `await` on a bare `repo.insertX()` statement compiles and silently skips the write.
  Mitigated by the full suite, the search step in the plan, and live smoke tests.
- `libsql` native loading locally on Node 24: prebuilt binaries exist; if missing, `npm rebuild libsql`.
- Transaction semantics: `advanceQueue`, `useLink`, and the seeding block depend on atomicity and
  are covered by existing tests.