/* eslint-disable @typescript-eslint/no-explicit-any */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mockUsers } from "./mockData";
import { databaseConfig, getDb, resetDb } from "./db";
import path from "node:path";

// Exercises the async adapter the whole backend now runs on: statements, batches,
// transactions, rollbacks and the connection selection rules.

beforeEach(async () => {
  await resetDb();
});

describe("adapter", () => {
  it("round-trips a row through prepare/get/all/run", async () => {
    await getDb()
      .prepare("INSERT INTO custom_role (role_id, queue_id, name, priority_weight) VALUES (?, ?, ?, ?)")
      .run("r-adapter", "q1", "Adapter role", 7);

    const row = await getDb().prepare("SELECT name FROM custom_role WHERE role_id = ?").get("r-adapter");
    expect(row?.name).toBe("Adapter role");

    const rows = await getDb().prepare("SELECT role_id FROM custom_role WHERE role_id = ?").all("r-adapter");
    expect(rows).toHaveLength(1);
  });

  it("reports changes from run()", async () => {
    const hit = await getDb().prepare("UPDATE custom_role SET name = ? WHERE role_id = ?").run("x", mockMockRoleId());
    expect(hit.changes).toBe(1);

    const miss = await getDb().prepare("UPDATE custom_role SET name = ? WHERE role_id = ?").run("x", "nope");
    expect(miss.changes).toBe(0);
  });

  it("exec runs several statements", async () => {
    await getDb().exec("CREATE TABLE adapter_t (x TEXT); INSERT INTO adapter_t VALUES ('a');");
    const rows = await getDb().prepare("SELECT x FROM adapter_t").all();
    expect(rows).toEqual([{ x: "a" }]);
  });

  it("commits a transaction", async () => {
    await getDb().transaction(async () => {
      await getDb()
        .prepare("INSERT INTO custom_role (role_id, queue_id, name, priority_weight) VALUES (?, ?, ?, ?)")
        .run("r-commit", "q1", "Committed", 1);
    });
    expect(await getDb().prepare("SELECT 1 FROM custom_role WHERE role_id = ?").get("r-commit")).toBeDefined();
  });

  it("rolls back a transaction that throws", async () => {
    await expect(
      getDb().transaction(async () => {
        await getDb()
          .prepare("INSERT INTO custom_role (role_id, queue_id, name, priority_weight) VALUES (?, ?, ?, ?)")
          .run("r-rollback", "q1", "Rolled back", 1);
        throw new Error("boom");
      })
    ).rejects.toThrow("boom");

    expect(await getDb().prepare("SELECT 1 FROM custom_role WHERE role_id = ?").get("r-rollback")).toBeUndefined();
  });

  it("rolls back repo-style calls that read getDb() inside the transaction", async () => {
    // Stands in for a service that calls repo.* without knowing it is inside a transaction.
    const insertViaGetDb = async (id: string) => {
      await getDb()
        .prepare("INSERT INTO custom_role (role_id, queue_id, name, priority_weight) VALUES (?, ?, ?, ?)")
        .run(id, "q1", "Nested", 1);
    };

    await expect(
      getDb().transaction(async () => {
        await insertViaGetDb("r-nested");
        throw new Error("boom");
      })
    ).rejects.toThrow("boom");

    expect(await getDb().prepare("SELECT 1 FROM custom_role WHERE role_id = ?").get("r-nested")).toBeUndefined();
  });

  it("joins an outer transaction instead of opening a second one", async () => {
    await getDb().transaction(async () => {
      await getDb().transaction(async () => {
        await getDb()
          .prepare("INSERT INTO custom_role (role_id, queue_id, name, priority_weight) VALUES (?, ?, ?, ?)")
          .run("r-inner", "q1", "Inner", 1);
      });
    });
    expect(await getDb().prepare("SELECT 1 FROM custom_role WHERE role_id = ?").get("r-inner")).toBeDefined();
  });

  it("rejects a constraint violation", async () => {
    await expect(
      getDb()
        .prepare("INSERT INTO user_credentials (user_id, email, password_hash, created_at) VALUES (?, ?, ?, ?)")
        .run("dup", mockUsers[0].email, "a:b", "now")
    ).rejects.toThrow(/UNIQUE/i);
  });

  it("seeds the demo data exactly once for concurrent first calls", async () => {
    vi.resetModules();
    const g = globalThis as any;
    const previous: Promise<any> | undefined = g.__smartQueueClient;
    delete g.__smartQueueClient;
    delete g.__smartQueueReady;

    try {
      const fresh = await import("./db");
      const [a, b] = await Promise.all([
        fresh.getDb().prepare("SELECT COUNT(*) AS n FROM user_credentials").get(),
        fresh.getDb().prepare("SELECT COUNT(*) AS n FROM user_credentials").get(),
      ]);
      expect(Number(a?.n)).toBe(mockUsers.length);
      expect(Number(b?.n)).toBe(mockUsers.length);
    } finally {
      g.__smartQueueClient = previous;
      delete g.__smartQueueReady;
    }
  });
});

describe("connection selection", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("prefers an explicit path", () => {
    vi.stubEnv("SMARTQUEUE_DB", "/tmp/example.db");
    vi.stubEnv("TURSO_DATABASE_URL", "libsql://example.turso.io");
    expect(databaseConfig()).toEqual({ url: `file:${path.resolve("/tmp/example.db")}` });
  });

  it("keeps :memory: and file: URLs verbatim", () => {
    vi.stubEnv("SMARTQUEUE_DB", ":memory:");
    expect(databaseConfig()).toEqual({ url: ":memory:" });

    vi.stubEnv("SMARTQUEUE_DB", "file:/tmp/verbatim.db");
    expect(databaseConfig()).toEqual({ url: "file:/tmp/verbatim.db" });
  });

  it("uses Turso when no override is set", () => {
    vi.stubEnv("SMARTQUEUE_DB", "");
    vi.stubEnv("TURSO_DATABASE_URL", "libsql://example.turso.io");
    vi.stubEnv("TURSO_AUTH_TOKEN", "token");
    expect(databaseConfig()).toEqual({ url: "libsql://example.turso.io", authToken: "token" });
  });

  it("falls back to data/smartqueue.db locally", () => {
    vi.stubEnv("SMARTQUEUE_DB", "");
    vi.stubEnv("TURSO_DATABASE_URL", "");
    expect(databaseConfig().url).toMatch(/data[\\/]smartqueue\.db$/);
  });
});

function mockMockRoleId(): string {
  return "r1";
}