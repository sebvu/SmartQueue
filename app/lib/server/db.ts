import { AsyncLocalStorage } from "node:async_hooks";
import fs from "node:fs";
import path from "node:path";
import type { Client, InStatement, InValue, ResultSet } from "@libsql/client";
import { DEMO_PASSWORD } from "./config";
import {
  mockAdminPermissions,
  mockCustomRoles,
  mockNotifications,
  mockOrganizations,
  mockQueueEntries,
  mockQueues,
  mockUsers,
} from "./mockData";
import { hashPassword } from "./password";
import { SCHEMA_SQL, TABLES_IN_DROP_ORDER } from "./schema";

// The real database (A4). One libSQL database, opened once and shared by every request.
//   - Where it lives: SMARTQUEUE_DB (path or ":memory:"), else TURSO_DATABASE_URL, else data/smartqueue.db.
//   - The tests set SMARTQUEUE_DB=":memory:" so they never touch a real database.
//   - The first time the database is created, it is filled with the demo data in mockData.ts.
//
// Vercel functions have no writable disk, so production points at Turso (hosted libSQL).
// The client is async, so getDb() returns a small handle around the `prepare().get/all/run`
// calls the rest of the backend already uses. Inside db.transaction() an AsyncLocalStorage
// routes every call to the open transaction, so services join it without extra parameters.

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
  batch(stmts: InStatement[]): Promise<void>;
  pragma(sql: string): Promise<void>;
  transaction<T>(fn: () => Promise<T> | T): Promise<T>;
};

// The slice of Client/Transaction the adapter needs.
type Exec = {
  execute(stmt: InStatement): Promise<ResultSet>;
  batch(stmts: InStatement[]): Promise<ResultSet[]>;
  executeMultiple(sql: string): Promise<void>;
};

export type DatabaseConfig = { url: string; authToken?: string };

const globalForDb = globalThis as unknown as {
  __smartQueueClient?: Promise<Client>;
  __smartQueueReady?: Promise<void>;
};

const activeTx = new AsyncLocalStorage<Exec>();

// Which database to open, in priority order: tests/dev override, hosted Turso, local file.
export function databaseConfig(): DatabaseConfig {
  const configured = process.env.SMARTQUEUE_DB;
  if (configured && (configured === ":memory:" || configured.startsWith("file:"))) return { url: configured };
  if (configured) return { url: `file:${path.resolve(configured)}` };
  if (process.env.TURSO_DATABASE_URL) {
    return { url: process.env.TURSO_DATABASE_URL, authToken: process.env.TURSO_AUTH_TOKEN };
  }
  const dir = path.join(process.cwd(), "data");
  fs.mkdirSync(dir, { recursive: true });
  return { url: `file:${path.join(dir, "smartqueue.db")}` };
}

function createClient(config: DatabaseConfig): Promise<Client> {
  const local = config.url === ":memory:" || config.url.startsWith("file:");
  // The web build speaks HTTP only: no native binding is loaded on Vercel.
  return (local ? import("@libsql/client") : import("@libsql/client/web")).then((mod) =>
    mod.createClient(config)
  );
}

function client(): Promise<Client> {
  return (globalForDb.__smartQueueClient ??= createClient(databaseConfig()));
}

// Runs once. A failed start is retried by the next request instead of being cached forever.
async function ready(): Promise<Client> {
  const db = await client();
  globalForDb.__smartQueueReady ??= init(db);
  try {
    await globalForDb.__smartQueueReady;
  } catch (err) {
    globalForDb.__smartQueueReady = undefined;
    throw err;
  }
  return db;
}

async function target(): Promise<Exec> {
  const tx = activeTx.getStore();
  if (tx) return tx;
  return ready();
}

function makeDb(resolve: () => Promise<Exec>): Db {
  const prepare = (sql: string): Statement => ({
    async get(...args) {
      const result = await (await resolve()).execute({ sql, args: args as InValue[] });
      return result.rows[0] as Row | undefined;
    },
    async all(...args) {
      const result = await (await resolve()).execute({ sql, args: args as InValue[] });
      return result.rows as Row[];
    },
    async run(...args) {
      const result = await (await resolve()).execute({ sql, args: args as InValue[] });
      return { changes: result.rowsAffected, lastInsertRowid: Number(result.lastInsertRowid ?? 0) };
    },
  });

  return {
    prepare,
    async exec(sql) {
      await (await resolve()).executeMultiple(sql);
    },
    async batch(stmts) {
      await (await resolve()).batch(stmts);
    },
    async pragma(sql) {
      await (await resolve()).execute(`PRAGMA ${sql}`);
    },
    async transaction(fn) {
      // Nested calls join the transaction already running.
      if (activeTx.getStore()) return await fn();
      const db = await ready();
      for (let attempt = 0; ; attempt++) {
        const tx = await db.transaction("write");
        try {
          const result = await activeTx.run(tx as Exec, async () => await fn());
          await tx.commit();
          return result;
        } catch (err) {
          try {
            await tx.rollback();
          } catch {
            // already closed
          }
          // libSQL serialises writers; a short retry rides out a concurrent commit.
          if (attempt < 4 && isBusy(err)) {
            await sleep(40 * (attempt + 1));
            continue;
          }
          throw err;
        } finally {
          tx.close();
        }
      }
    },
  };
}

function isBusy(err: unknown): boolean {
  return /SQLITE_BUSY|database is locked/i.test(err instanceof Error ? err.message : String(err));
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

const db = makeDb(target);

export function getDb(): Db {
  return db;
}

async function init(client: Client): Promise<void> {
  const raw = makeDb(async () => client as Exec);
  if (client.protocol === "file") await client.execute("PRAGMA journal_mode = WAL");
  await client.execute("PRAGMA foreign_keys = ON");
  await client.executeMultiple(SCHEMA_SQL);
  await migrate(raw);
  await seedIfEmpty(raw);
}

// Wipes every table and loads the demo data again. Tests call this in beforeEach.
export async function resetDb(): Promise<Db> {
  const client = await ready();
  const raw = makeDb(async () => client as Exec);
  await client.execute("PRAGMA foreign_keys = OFF");
  for (const table of TABLES_IN_DROP_ORDER) await client.execute(`DROP TABLE IF EXISTS ${table}`);
  await client.execute("PRAGMA foreign_keys = ON");
  await client.executeMultiple(SCHEMA_SQL);
  await migrate(raw);
  await seedIfEmpty(raw);
  return db;
}

// Databases created before a column existed keep their old tables (CREATE TABLE IF NOT EXISTS
// does not change them), so new columns are added here. Safe to run every time.
export async function migrate(db: Db): Promise<void> {
  const hasColumn = async (table: string, column: string) =>
    (await db.prepare(`PRAGMA table_info(${table})`).all()).some((c) => c.name === column);

  // Two cold instances can race the same ALTER; the loser sees "duplicate column".
  const addColumn = async (table: string, column: string, definition: string) => {
    if (await hasColumn(table, column)) return;
    try {
      await db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
    } catch (err) {
      if (!/duplicate column/i.test(err instanceof Error ? err.message : String(err))) throw err;
    }
  };

  await addColumn("queue_entry", "served_at", "TEXT");
  // Sessions now expire. Old sessions have no expiry date, so they are cleared and people log in again.
  if (!(await hasColumn("session", "expires_at"))) {
    await db.exec("DELETE FROM session");
    await db.exec("ALTER TABLE session ADD COLUMN expires_at TEXT NOT NULL DEFAULT ''");
  }
  await addColumn(
    "queue",
    "requires_approval",
    "INTEGER NOT NULL DEFAULT 0 CHECK (requires_approval IN (0, 1))"
  );
  // Deleting an organization or queue now only marks it with a date (nothing is erased).
  await addColumn("organization", "deleted_at", "TEXT");
  await addColumn("queue", "deleted_at", "TEXT");
  // Owners can now choose whether each admin may serve and remove people. Existing admins keep both.
  for (const column of ["can_serve_entries", "can_remove_entries"]) {
    await addColumn("admin_permission", column, `INTEGER NOT NULL DEFAULT 1 CHECK (${column} IN (0, 1))`);
  }
}

// Demo data only: a finished visit started being served partway through, and the visit
// being served now started 10 minutes after joining. Real visits get the real time from advanceQueue.
export function seedServedAt(joinedAt: string, endedAt: string | null, status: string): string | null {
  const utc = (t: string) => Date.parse(t.endsWith("Z") ? t : `${t}Z`);
  const format = (ms: number) => new Date(ms).toISOString().slice(0, 19) + (joinedAt.endsWith("Z") ? "Z" : "");
  if (status === "SERVING") return format(utc(joinedAt) + 10 * 60000);
  if (status === "COMPLETED" && endedAt) {
    const start = utc(joinedAt);
    const minutes = Math.max(1, Math.round(((utc(endedAt) - start) * 0.4) / 60000));
    return format(start + minutes * 60000);
  }
  return null;
}

// ---- Queue order ----
// WAITING entries are ordered by their highest role priority_weight (bigger first),
// then by who joined first. Both the position column and the API use this one rule.
export const WAITING_ORDER_SQL = `
  SELECT e.entry_id AS entry_id,
         ROW_NUMBER() OVER (
           ORDER BY COALESCE(w.weight, 0) DESC, e.joined_at ASC, e.entry_id ASC
         ) AS rank
  FROM queue_entry e
  LEFT JOIN (
    SELECT er.entry_id AS entry_id, MAX(r.priority_weight) AS weight
    FROM queue_entry_role er
    JOIN custom_role r ON r.role_id = er.role_id
    GROUP BY er.entry_id
  ) w ON w.entry_id = e.entry_id
  WHERE e.queue_id = ? AND e.status = 'WAITING'`;

// Rewrites queue_entry.position for one queue: 1, 2, 3... for WAITING entries, NULL for the rest.
export async function refreshPositions(db: Db, queueId: string): Promise<void> {
  await db.prepare("UPDATE queue_entry SET position = NULL WHERE queue_id = ?").run(queueId);
  await db.prepare(
    `WITH ranked AS (${WAITING_ORDER_SQL})
     UPDATE queue_entry
     SET position = (SELECT rank FROM ranked WHERE ranked.entry_id = queue_entry.entry_id)
     WHERE queue_id = ? AND status = 'WAITING'`
  ).run(queueId, queueId);
}

// ---- Seeding ----

let demoPasswordHash: string | null = null;

// Demo users get a real hash of DEMO_PASSWORD, so you can log in as sam@example.com.
// Hashing is slow on purpose, so it is done once and reused.
function seedPasswordHash(stored: string | null): string | null {
  if (stored === null || !stored.startsWith("fake-hash")) return stored;
  demoPasswordHash ??= hashPassword(DEMO_PASSWORD);
  return demoPasswordHash;
}

// One batch, so the whole seed lands atomically. INSERT OR IGNORE makes a second cold
// instance that raced the empty check harmless instead of failing on the first duplicate.
async function seedIfEmpty(db: Db): Promise<void> {
  const count = await db.prepare("SELECT COUNT(*) AS n FROM user_credentials").get();
  if (Number(count?.n ?? 0) > 0) return;

  const stmts: InStatement[] = [];
  const add = (sql: string, args: InValue[]) => stmts.push({ sql, args });

  for (const u of mockUsers) {
    add(
      `INSERT OR IGNORE INTO user_credentials (user_id, email, password_hash, auth_provider, role, created_at)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [u.userId, u.email, seedPasswordHash(u.passwordHash), u.authProvider, u.role, u.createdAt]
    );
    add("INSERT OR IGNORE INTO user_profile (user_id, full_name, email) VALUES (?, ?, ?)", [
      u.userId,
      u.name,
      u.email,
    ]);
  }

  for (const o of mockOrganizations) {
    add(
      "INSERT OR IGNORE INTO organization (org_id, owner_id, name, total_capacity_limit, created_at) VALUES (?, ?, ?, ?, ?)",
      [o.orgId, o.ownerId, o.name, o.totalCapacityLimit, o.createdAt]
    );
  }

  for (const q of mockQueues) {
    add(
      `INSERT OR IGNORE INTO service (service_id, org_id, name, description, expected_duration_minutes, priority_level, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [q.serviceId, q.orgId, q.name, q.description, q.expectedDurationMinutes, q.priorityLevel, q.createdAt]
    );
    const status = !q.isActive ? "INACTIVE" : q.isOpen ? "OPEN" : "CLOSED";
    add("INSERT OR IGNORE INTO queue (queue_id, service_id, status, max_capacity, created_at) VALUES (?, ?, ?, ?, ?)", [
      q.queueId,
      q.serviceId,
      status,
      q.maxCapacity,
      q.createdAt,
    ]);
  }

  for (const r of mockCustomRoles) {
    add("INSERT OR IGNORE INTO custom_role (role_id, queue_id, name, priority_weight) VALUES (?, ?, ?, ?)", [
      r.roleId,
      r.queueId,
      r.name,
      r.priorityWeight,
    ]);
  }

  for (const e of mockQueueEntries) {
    add(
      "INSERT OR IGNORE INTO queue_entry (entry_id, queue_id, user_id, joined_at, served_at, ended_at, status) VALUES (?, ?, ?, ?, ?, ?, ?)",
      [e.entryId, e.queueId, e.userId, e.joinedAt, seedServedAt(e.joinedAt, e.endedAt, e.status), e.endedAt, e.status]
    );
    for (const roleId of e.roleIds) {
      add("INSERT OR IGNORE INTO queue_entry_role (entry_id, role_id) VALUES (?, ?)", [e.entryId, roleId]);
    }
  }

  for (const p of mockAdminPermissions) {
    add(
      `INSERT OR IGNORE INTO admin_permission (permission_id, user_id, queue_id, can_approve_entries, can_assign_roles,
         can_create_roles, can_create_links, can_override_messages) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        p.permissionId,
        p.userId,
        p.queueId,
        +p.canApproveEntries,
        +p.canAssignRoles,
        +p.canCreateRoles,
        +p.canCreateLinks,
        +p.canOverrideMessages,
      ]
    );
  }

  for (const n of mockNotifications) {
    add(
      `INSERT OR IGNORE INTO notification (notification_id, user_id, entry_id, type, message, status, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [n.notificationId, n.userId, n.entryId, n.type, n.message, n.isRead ? "VIEWED" : "SENT", n.createdAt]
    );
  }

  await db.batch(stmts);
  for (const q of mockQueues) await refreshPositions(db, q.queueId);
}