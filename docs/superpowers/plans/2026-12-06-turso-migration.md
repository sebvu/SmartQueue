# Turso migration Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Move SmartQueue's database from a local `better-sqlite3` file to a hosted Turso (libSQL) database so login and all data survive on Vercel.

**Architecture:** Replace the native sync client with an async libSQL client behind a `getDb()` handle that keeps the `prepare().get/all/run` shape. An `AsyncLocalStorage` routes every call to the open transaction, so services inside `db.transaction()` join it without signature changes. SQL, schema, routes, and response shapes stay the same; call sites gain `await`.

**Tech Stack:** Next.js 16 App Router, TypeScript, `@libsql/client` (libSQL/SQLite dialect), Turso, Vitest.

**Spec:** `docs/superpowers/specs/2026-12-06-turso-migration-design.md`

## Global Constraints

- Every SQL statement stays in `app/lib/server/repo.ts`, `db.ts`, `reportQueries.ts`, or `joinLinkService.ts`; routes never write SQL.
- `docs/schema.sql` must stay byte-identical to `SCHEMA_SQL` (existing test enforces it).
- Tests keep using `SMARTQUEUE_DB=":memory:"` and `beforeEach(() => resetStore())`.
- `SMARTQUEUE_DB` stays the highest-precedence override; local dev with no env still uses `data/smartqueue.db`.
- `better-sqlite3` and `@types/better-sqlite3` are removed. `@libsql/client` and `libsql` are added and both stay in `serverExternalPackages`.
- No secrets in the repo; env values only in `.env.local` / Vercel.
- During Tasks 2–5 `npx tsc --noEmit` is expected to be red. Each task gates on its own listed test command.

## Review Focus

1. A write issued without `await` (bare `repo.insertX()`) compiles and is silently skipped — the grep sweep in Task 6 and the full suite must catch it.
2. `advanceQueue`, `joinLinkService.useLink`, `insertEntry`, `updateQueue`, and seeding are multi-statement writes. A throw after the first statement must leave no partial change (rollback test in Task 1; existing tests in Task 5).
3. Two requests on one cold instance must not both run schema/seed (single `ready()` promise, tested in Task 1).
4. A duplicate email racing a register must still answer 400, not 500 (`register.test.ts`).
5. Local dev with no env and the test env with `:memory:` must keep working (Task 1 URL-selection tests).

---

### Task 1: libSQL adapter and database lifecycle

**Files:**
- Modify: `package.json`, `next.config.ts`
- Modify: `app/lib/server/db.ts`
- Modify: `app/lib/server/schema.ts` (add `schemaStatements`)
- Modify: `app/lib/server/store.ts`
- Modify: `app/lib/server/database.test.ts` (schema-file block only)
- Modify: `vitest.config.ts` (keep `SMARTQUEUE_DB: ":memory:"`)
- Test: `app/lib/server/dbAdapter.test.ts` (new)

**Interfaces:**
- Produces: `getDb(): Db`, `resetDb(): Promise<void>`, `migrate(db: Db): Promise<void>`, `seedIfEmpty(db: Db): Promise<void>`, `refreshPositions(db: Db, queueId: string): Promise<void>`, `schemaStatements(): string[]`, `resetStore(): Promise<void>`, and the `Db`, `Statement`, `Row`, `RunResult` types below.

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
  exec(sql: string): Promise<void>;
  pragma(sql: string): Promise<void>;
  transaction<T>(fn: () => Promise<T> | T): Promise<T>;
};
```

- [x] **Step 1: Swap dependencies**

```bash
npm uninstall better-sqlite3 @types/better-sqlite3
npm install @libsql/client
```

In `next.config.ts` set `serverExternalPackages: ["@libsql/client", "libsql"]`.

- [x] **Step 2: Write the failing adapter test**

Create `app/lib/server/dbAdapter.test.ts`. Use `beforeEach(async () => { await resetDb(); })`. Cases and expected results:

```ts
it("round-trips a row through prepare/get/all/run")
// insert via prepare().run, then get() returns it and all() returns it

it("reports changes from run()")
// UPDATE matching one row -> changes === 1; UPDATE matching none -> changes === 0

it("exec runs several statements")
// exec("CREATE TABLE t (x TEXT); INSERT INTO t VALUES ('a');") then SELECT sees 1 row

it("commits a transaction")
// inside db.transaction insert a role row; after resolve a fresh get() sees it

it("rolls back a transaction that throws")
// throw after an insert; after rejects, get() returns undefined

it("rolls back nested repo-style calls that use getDb()")
// helper function calls getDb().prepare(...).run(...) inside transaction; outer throw removes it

it("rejects a constraint violation")
// duplicate user_credentials email -> await expect(...run()).rejects.toThrow(/UNIQUE/)

it("uses data/smartqueue.db when SMARTQUEUE_DB is unset")
// vi.stubEnv("SMARTQUEUE_DB", ""); expect(getDb()).toBeDefined() and schema query works

it("runs init only once for two concurrent first calls")
// vi.resetModules(); await Promise.all([firstQuery(), firstQuery()]); expect user_credentials count === mockUsers.length
```

- [x] **Step 3: Run it and confirm it fails**

Run: `npx vitest run app/lib/server/dbAdapter.test.ts`
Expected: FAIL — `getDb().prepare` methods are not functions / no `resetDb` promise.

- [x] **Step 4: Implement `db.ts`**

Replace the file. Keep `seedServedAt`, `WAITING_ORDER_SQL`, and `DEMO_PASSWORD` seeding behaviour. Implementation points:
- Module state on `globalThis`: `__sqClient` (a `Promise<Client>`), `__sqReady` (`Promise<void>`), `__sqInit` (boolean).
- `databaseConfig()` precedence exactly as the spec's "Connection selection"; create the `data/` directory only for the local-file branch.
- Dynamic import: `@libsql/client/web` when the URL is remote, `@libsql/client` otherwise. Type-only imports from `@libsql/client`.
- `target()`: `await client()`; if `initializing > 0` return the raw client; else `await ready()` and return `store.getStore() ?? client()`.
- `ready()` starts `init(client)` once and caches the promise; `init` runs `PRAGMA foreign_keys = ON`, WAL for file URLs only, `batch(schemaStatements())`, `migrate`, `seedIfEmpty`.
- `transaction(fn)`: if a store value already exists, `return fn()`; else `client().transaction("write")`, `store.run(tx, fn)`, `commit`, `rollback` on throw.
- `exec(sql)` splits on `;` and `batch`es; `pragma(sql)` uses `execute`.
- `RunResult.changes` comes from `rowsAffected`; `lastInsertRowid` from `lastInsertRowid`.

- [x] **Step 5: Add `schemaStatements()` to `schema.ts`**

```ts
export function schemaStatements(): string[] {
  return SCHEMA_SQL.split(";").map((s) => s.trim()).filter(Boolean);
}
```

Do not change `SCHEMA_SQL`.

- [x] **Step 6: Make `store.ts` and `database.test.ts` schema block async**

`resetStore` becomes `async` and awaits `resetDb()`. In `database.test.ts`, replace `import Database from "better-sqlite3"` in the "keeps data after the database is closed and opened again" test with two `createClient({ url: \`file:${file}\` })` clients, `batch(schemaStatements())`, `await` every call, and `client.close()`. Leave the `docs/schema.sql` comparison untouched.

- [x] **Step 7: Run the gates**

Run: `npx vitest run app/lib/server/dbAdapter.test.ts` → PASS.
Run: `npx vitest run app/lib/server/database.test.ts -t "schema file"` → PASS.

- [x] **Step 8: Commit**

```bash
git add package.json package-lock.json next.config.ts app/lib/server/db.ts app/lib/server/schema.ts app/lib/server/store.ts app/lib/server/database.test.ts app/lib/server/dbAdapter.test.ts
git commit -m "feat(db): add async libSQL adapter and Turso connection"
```

---

### Task 2: Convert the repository layer

**Files:**
- Modify: `app/lib/server/repo.ts`
- Test: `app/lib/server/database.test.ts` (rules block)

**Interfaces:**
- Consumes: `Db`, `getDb`, `refreshPositions` from Task 1.
- Produces: every exported function in `repo.ts` keeps its name, parameters, and return type, but returns `Promise<...>`. `toEntry` becomes `Promise<QueueEntry>`.

- [x] **Step 1: Convert `repo.ts`**

Apply to all 56 exported functions:
- `export function` → `export async function`.
- `await` every `getDb().prepare(...).run/get/all`, every `findX`/`listX` call, and every `roleIdsFor`.
- `rows.map(toEntry)` → `await Promise.all(rows.map(toEntry))`; same for `SERVING`-entry mapping and `listWaitingOrdered`'s `findEntry` map.
- `.run(...).changes` → `(await ....run(...)).changes` for the 7 sites (`deleteAdminPermission`, `setNotificationStatus`, `markAllNotificationsViewed`, `deleteQueue`, `countJoinLinkUse`, and the two `deleteCustomRole`-style reads).
- `db.transaction(fn)()` → `await db.transaction(fn)` in all 10 sites.
- `refreshPositions(db, id)` → `await refreshPositions(db, id)`.
- `listManagedQueues` may keep its loop but must `await Promise.all(...)` the `findQueue` calls.

- [x] **Step 2: Run the DB rules gate**

Run: `npx vitest run app/lib/server/database.test.ts -t "database rules"`
Expected: PASS for the schema-rule cases (assertions that throw become `await expect(run(...)).rejects.toThrow(/.../)` — apply that edit in this task).

- [x] **Step 3: Confirm no sync DB use remains in the file**

Run: `grep -nE "\.(get|all|run)\(" app/lib/server/repo.ts | grep -v await`
Expected: no line that is missing an `await`.

- [x] **Step 4: Commit**

```bash
git add app/lib/server/repo.ts app/lib/server/database.test.ts
git commit -m "refactor(repo): make the query layer async"
```

---

### Task 3: Convert the service layer

**Files:**
- Modify: `app/lib/server/access.ts`, `auth.ts`, `pageAuth.ts`, `tempAuthService.ts`, `registerService.ts`, `profileService.ts`, `sessionService.ts`, `myEntriesService.ts`, `notificationService.ts`, `queueUserService.ts`, `queueAdminService.ts`, `lineService.ts`, `joinLinkService.ts`, `reportService.ts`, `reportQueries.ts`, `queueLogic.ts`, `queueAssistant.ts`

**Interfaces:**
- Consumes: the now-async `repo.*` functions from Task 2.
- Produces: every exported function in these files keeps its name and parameters, returns `Promise<...>`, and its callers must `await`.

- [x] **Step 1: Convert each function**

- `export function` → `export async function`; `await` every `repo.*` call, `generateId` stays sync.
- `hashPassword`/`verifyPassword` stay sync (scrypt).
- `reportQueries.ts`: `await getDb().prepare(...).all/get(...)`.
- `joinLinkService.useLink`: `return await getDb().transaction(async () => ...)`, and `await repo.countJoinLinkUse(...)`, `await joinQueue(...)`.
- `sessionService.buildSession`: `await` the repo calls and `getMyProfile`/`getMyCurrentEntries`, and `await Promise.all` around the `affiliations`/entries work where needed.
- `queueLogic`, `queueAssistant`: `await` only the repo/service calls; pure helpers stay sync.

- [x] **Step 2: Confirm no sync DB use remains**

Run: `grep -rnE "repo\.[a-zA-Z]+\(" app/lib/server --include=*.ts | grep -v "\.test\.ts" | grep -v await`
Expected: no hits outside `export async function` declarations.

- [x] **Step 3: Commit**

```bash
git add app/lib/server
git commit -m "refactor(services): await the async query layer"
```

---

### Task 4: Convert routes and server components

**Files:**
- Modify: every `app/api/**/route.ts` (36 files), `app/(app)/layout.tsx`, `app/(public)/layout.tsx`, `app/join/[token]/page.tsx`, and the `app/(app)/*/page.tsx` files that call `ensureSession`

**Interfaces:**
- Consumes: async services from Task 3.

- [x] **Step 1: Await handlers**

- Every route body: `await` each service/repo/access call. Handlers are already `async`; `handle()` already allows promises.
- `app/api/auth/session/route.ts`: `ok(await buildSession((await requireUser(request)).userId))`.
- `app/(app)/layout.tsx`: `const snapshot = await buildSession(user.userId)`.
- Any page already `async` just gains `await` in front of `ensureSession()`/`getUserFromCookies()`.
- `app/(public)/layout.tsx` and `app/join/[token]/page.tsx`: await `getUserFromCookies()`.

- [x] **Step 2: Typecheck the call sites**

Run: `npx tsc --noEmit`
Expected: zero errors (Tasks 2–3 are complete by now).

- [x] **Step 3: Commit**

```bash
git add app/api "app/(app)" "app/(public)"
git commit -m "refactor(routes): await async services"
```

---

### Task 5: Convert the test suite

**Files:**
- Modify: all 17 `app/lib/server/*.test.ts` files

- [x] **Step 1: Mechanically update each test file**

- `beforeEach(() => resetStore())` → `beforeEach(async () => { await resetStore(); })`.
- `await` every `repo.*`, service, route-handler, and raw `getDb().prepare(...)` call.
- `expect(() => run(...)).toThrow(/x/)` → `await expect(run(...)).rejects.toThrow(/x/)`.
- Local `run` helpers become `async` and return `await getDb().prepare(sql).run(...args)`.
- Route results that were sync become `await`ed; `json(await handler(req))`.
- Keep every assertion and test name unchanged.

- [x] **Step 2: Run the full suite until green**

Run: `npm test`
Expected: PASS. Fix only test-conversion mistakes here (missing `await`, old sync helper), not product behaviour.

- [x] **Step 3: Commit**

```bash
git add app/lib/server
git commit -m "test: await the async database layer"
```

---

### Task 6: Sweep for un-awaited writes

- [x] **Step 1: Search**

Run: `grep -rnE "(^|[^a-zA-Z.])(repo\.[a-zA-Z]+|getDb\(\)[^;]*\.(run|exec))\(" app --include=*.ts | grep -v "\.test\.ts" | grep -v await | grep -v "export "`
Expected: empty. Any hit is a missing `await`.

- [x] **Step 2: Run typegen and typecheck**

Run: `npx next typegen && npx tsc --noEmit` → no errors.

---

### Task 7: Configuration, docs, and deployment

**Files:**
- Create: `.env.example`
- Modify: `.gitignore` (keep `.env*`, add `!.env.example`)
- Modify: `docs/DATABASE.md`, `README.md`, `AGENTS.md`

- [x] **Step 1: `.env.example`**

```dotenv
# Hosted database (Vercel). Leave both unset for local dev.
TURSO_DATABASE_URL=libsql://<db>-<org>.turso.io
TURSO_AUTH_TOKEN=

# Optional: override the local SQLite file or force an in-memory database.
# SMARTQUEUE_DB=:memory:
```

- [x] **Step 2: Docs**

`docs/DATABASE.md` and `AGENTS.md`: state that production uses Turso via `TURSO_*`, local/tests use a file or `:memory:`, and SQL still lives in `repo.ts`. `README.md`: one section on creating the Marketplace database, the two env vars, and disabling Deployment Protection.

- [x] **Step 3: Commit**

```bash
git add .env.example .gitignore docs README.md AGENTS.md
git commit -m "docs: document the Turso setup"
```

---

### Task 8: Full verification and live deploy

**Progress (2026-12-06):** Tasks 1–7 are committed on `agent/turso-migration`. Local gates pass: typecheck clean, 225/225 tests, build OK, lint at the three pre-existing errors. A local `next start` smoke test against a file database passed login → session → register, and the new account still logged in after a server restart.

Live verification passed with the Turso database: local `next start` under the pulled `.env.local` seeded and served login/session/register, and the probe account logged in after a restart; the promoted deployment then passed health, sign-in for a seeded and a freshly registered account, authenticated session/entries, a wrong-password 401, and a re-login after 150 seconds idle (a cold start).

- [x] **Step 1: Local verification**

Run, in order, and paste each result: `npx next typegen`, `npx tsc --noEmit`, `npm test`, `npm run lint`, `npm run build`.
Expected: typecheck/test/build clean; lint shows only the four pre-existing findings (unescaped apostrophe in `login.tsx`, unused `req`, unused `Image`/`styles`).

- [x] **Step 2: User creates the database**

Vercel → Storage/Marketplace → Turso → create database for the project. Confirm `TURSO_DATABASE_URL` and `TURSO_AUTH_TOKEN` exist for Production and Preview. Copy both into `.env.local`. Turn off Deployment Protection.

- [x] **Step 3: Smoke test the real flows**

Against a local `npm run build && npm start` with the Turso env: login as `sam@example.com` / `password123` → 200 + `Set-Cookie`; `GET /api/auth/session` with that cookie → 200; register `probe+<ts>@example.com` → 201; restart the server and log in as the new account → success (proves it is not in `/tmp`).

- [x] **Step 4: Deploy and repeat against the URL**

After deploy, repeat the same three requests against the production URL with `curl`; then wait for a cold start and log in as the registered probe account again.

- [ ] **Step 5: Commit any fixes, then report**

Report: each command's result, the probe account's login working after restart, and the production URL.
