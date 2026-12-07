# QueueSmart database (A4)

The backend speaks SQL through [libSQL](https://github.com/tursodatabase/libsql-client-ts). Locally it opens a
**SQLite file** (`data/smartqueue.db`, created and filled with the demo data the first time the app runs);
in deployment it talks to a hosted **Turso** database. The SQL, schema, and queries are identical either way.
Delete the local file and restart to get a fresh copy of the demo data.
The tests use an in-memory database (`SMARTQUEUE_DB=":memory:"`, set in `vitest.config.ts`), so they never touch the file.

## Which database opens

`databaseConfig()` in `db.ts` picks the connection in this order:

1. `SMARTQUEUE_DB` — a path, `file:...`, or `:memory:` (tests and local overrides).
2. `TURSO_DATABASE_URL` + `TURSO_AUTH_TOKEN` — the hosted database (Vercel).
3. `data/smartqueue.db` — the default local file.

Vercel's functions have a read-only filesystem, so production must use `TURSO_*`; see `README.md` for the
Marketplace setup. Never commit `.env.local`; `.env.example` lists the variable names.

The client library differs per connection: the hosted path loads `@libsql/client/web` (HTTP only, no native
binding on Vercel) while local file and memory databases load `@libsql/client`. Both satisfy the small
sync-shaped adapter in `db.ts`; callers just `await` it.

## Where things are

| File | What it does |
|---|---|
| `app/lib/server/schema.ts` | The `CREATE TABLE` statements. `docs/schema.sql` is a copy of this text (a test fails if they differ). |
| `app/lib/server/db.ts` | Opens the database, creates the tables, loads the demo data, keeps `queue_entry.position` correct, and wraps every call in the adapter. |
| `app/lib/server/repo.ts` | **Every query lives here.** Routes and services call these functions and never write SQL. |
| `app/lib/server/mockData.ts` | The demo data that seeds a new database. |

## A4 tables

| A4 name | Table | Notes |
|---|---|---|
| UserCredentials | `user_credentials` | email (unique, ignores case), scrypt password hash, `role` USER or ADMIN |
| UserProfile | `user_profile` | full name, email (foreign key), phone, preferences (JSON text) |
| Service | `service` | name, description, expected duration, priority level |
| Queue | `queue` | `service_id` foreign key, status OPEN / CLOSED / INACTIVE, capacity, created date |
| QueueEntry | `queue_entry` | queue, user, `position`, join time, status |
| Notification / History | `notification` | message, timestamp, status SENT / VIEWED. History = finished `queue_entry` rows |

Also: `organization`, `custom_role`, `queue_entry_role`, `admin_permission`, `session`.

The API still shows a service and its queue as one object (`Queue` in `types.ts`); `repo.ts` joins the two tables.

## Adding database code

Everything is async now (`better-sqlite3` is gone). Always `await` the adapter in `db.ts` and every function
in `repo.ts`; a forgotten `await` compiles and silently skips the write.

1. Add an `async` function to `repo.ts` that takes and returns the plain objects from `types.ts`.
2. Call it with `await` from your service or route. Use `await db.transaction(async () => { ... })` when a change
   touches more than one table. Nested transactions join the outer one, and `SQLITE_BUSY` is retried.
3. The database rejects bad data (missing fields, too-long text, unknown statuses, duplicate emails). A route can
   catch the error and answer 400, like `addQueue` does.
4. Test it in `app/lib/server/` with `beforeEach(async () => { await resetStore(); })`, which reloads the demo data.

## Changes from A3 worth knowing

- `getStore()` is gone. Use the functions in `repo.ts` instead.
- `/api/userAuth` now hashes passwords (it shares the code behind `/api/auth/*`).
- New: `GET` and `PATCH /api/me/profile`. `/api/auth/me` now includes `role`.
- `serveUser` runs in one transaction (finish the current person and start the next together).

## Reports and `served_at` (Final Project)

`queue_entry.served_at` is new. It holds the time service started (when the status became SERVING).
Average wait = `served_at - joined_at`. Average service time = `ended_at - served_at` (completed visits only).
It is filled in by `setEntryStatus` and `advanceQueue` in repo.ts.

Existing local databases are upgraded automatically: `migrate()` in db.ts adds the column if it is missing,
so nobody has to delete `data/smartqueue.db`. The report SQL lives in `reportQueries.ts` and only reads data.

## Admin line permissions (Final Project)

`admin_permission` has two more columns: `can_serve_entries` and `can_remove_entries` (0 or 1, default 1).
Owners change them from the admin dashboard. Existing databases get them through `migrate()` in db.ts,
turned on, so current admins keep the abilities they had.

## Join links (Final Project)

New table `join_link`: one row per shareable link (`token` is the secret part of the address), with optional `max_uses`
and `expires_at`, a `use_count`, and `revoked_at` when staff turn it off. It is created automatically on startup
(`CREATE TABLE IF NOT EXISTS`), so existing databases need nothing. Deleting a queue removes its links.

## Approval and priority roles (Final Project)

`queue.requires_approval` (0 or 1, default 0) is new; `migrate()` adds it to existing databases, turned off.
The approval, role and permission features use tables that already existed: `custom_role`, `queue_entry_role`, and the
`can_approve_entries`, `can_assign_roles` and `can_create_roles` columns of `admin_permission`.

## Soft delete (Final Project)

`organization.deleted_at` and `queue.deleted_at` are new (NULL means not deleted). `migrate()` adds them to existing
databases. The shared lookups in repo.ts (findOrganization, findQueue, listQueues, the session's organization lists,
admin queue ids) and the report queries skip deleted rows, so everything built on them hides deleted items without
extra checks. No rows are removed, per the team's no-hard-deletes rule.
