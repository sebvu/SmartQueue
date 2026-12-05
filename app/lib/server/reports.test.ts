/* eslint-disable @typescript-eslint/no-explicit-any */
import { beforeEach, describe, expect, it } from "vitest";
import { GET as reportsGet } from "@/app/api/admin/reports/route";
import { createSession } from "./auth";
import { csvCell, toCsv } from "./csv";
import { getDb, migrate, seedServedAt } from "./db";
import { joinQueue } from "./queueUserService";
import * as repo from "./repo";
import { generateReport, reportToCsv, reportableQueues } from "./reportService";
import { resetStore } from "./store";

// Tests for the reporting module: who may see reports, the filters, the numbers, and the CSV export.
const ADMIN = "u2"; // Adam Admin: admin permission on q1, q2, q4
const OWNER = "u1"; // Olivia Owner: owns the whole University Student Services organization (q1 to q5)
const USER = "u3"; // Sam Student: a normal user

const as = (userId: string | null, query = "") =>
  new Request(`http://x/api/admin/reports${query}`, {
    headers: userId ? { authorization: `Bearer ${createSession(userId)}` } : {},
  });
const json = async (r: Response) => (await r.json()) as any;
const report = (userId: string, params: Parameters<typeof generateReport>[1] = {}) =>
  generateReport(repo.findUserById(userId)!, params);
const metric = (userId: string, name: string, params = {}) =>
  report(userId, { type: "summary", ...params }).rows.find((r) => r.metric === name)!.value;

beforeEach(() => resetStore());

describe("csv", () => {
  it("quotes values that contain commas, quotes or line breaks", () => {
    expect(csvCell("plain")).toBe("plain");
    expect(csvCell("a,b")).toBe('"a,b"');
    expect(csvCell('say "hi"')).toBe('"say ""hi"""');
    expect(csvCell("two\nlines")).toBe('"two\nlines"');
  });
  it("writes numbers as they are and empty values as nothing", () => {
    expect(csvCell(-5)).toBe("-5");
    expect(csvCell(0)).toBe("0");
    expect(csvCell(null)).toBe("");
    expect(csvCell(undefined)).toBe("");
  });
  it("defuses text that a spreadsheet would run as a formula", () => {
    for (const text of ["=SUM(A1)", "+1", "-1+2", "@cmd", "\tx"]) expect(csvCell(text).startsWith("'")).toBe(true);
  });
  it("builds a header row and one line per row, with CRLF and a byte order mark", () => {
    const text = toCsv(
      [{ key: "a", label: "A" }, { key: "b", label: "B, the second" }],
      [{ a: 1, b: "x" }, { a: null, b: "y,z" }]
    );
    expect(text).toBe('﻿A,"B, the second"\r\n1,x\r\n,"y,z"\r\n');
  });
});

describe("who can see reports", () => {
  it("needs login (401)", async () => {
    expect((await reportsGet(as(null))).status).toBe(401);
  });
  it("refuses normal users (403)", async () => {
    const res = await reportsGet(as(USER));
    expect(res.status).toBe(403);
    expect((await json(res)).error.code).toBe("FORBIDDEN");
  });
  it("lets an admin see only the queues they are allowed to manage", () => {
    expect(reportableQueues(repo.findUserById(ADMIN)!).map((q) => q.queueId).sort()).toEqual(["q1", "q2", "q4"]);
    expect(reportableQueues(repo.findUserById(OWNER)!).map((q) => q.queueId).sort()).toEqual(["q1", "q2", "q3", "q4", "q5"]);
    expect(report(ADMIN).queues.length).toBe(3);
  });
  it("refuses a queue the admin does not manage (403) and reports a missing queue (404)", () => {
    expect(() => report(ADMIN, { queueId: "q6" })).toThrow(expect.objectContaining({ status: 403 }));
    expect(() => report(ADMIN, { queueId: "nope" })).toThrow(expect.objectContaining({ status: 404 }));
  });
  it("can narrow to one queue", () => {
    const rows = report(ADMIN, { type: "queues", queueId: "q2" }).rows;
    expect(rows.map((r) => r.service)).toEqual(["Financial Aid"]);
  });
});

describe("input checks", () => {
  const fields = (params: Parameters<typeof generateReport>[1]) => {
    try {
      report(OWNER, params);
    } catch (e: any) {
      return e.fields;
    }
  };
  it("rejects an unknown report type", () => {
    expect(fields({ type: "secrets" }).type).toBeTruthy();
  });
  it("rejects dates that are not real dates", () => {
    expect(fields({ from: "12/01/2026" }).from).toBeTruthy();
    expect(fields({ to: "2026-02-31" }).to).toBeTruthy();
  });
  it("rejects a From that is after To", () => {
    expect(fields({ from: "2026-10-02", to: "2026-10-01" }).to).toBeTruthy();
  });
  it("rejects an unknown format on the route", async () => {
    const res = await reportsGet(as(OWNER, "?format=xlsx"));
    expect(res.status).toBe(400);
    expect((await json(res)).error.fields.format).toBeTruthy();
  });
  it("turns the same errors into 400 responses", async () => {
    expect((await reportsGet(as(OWNER, "?type=nope"))).status).toBe(400);
  });
});

describe("numbers (demo data)", () => {
  it("summarizes usage for the admin's three queues", () => {
    expect(metric(ADMIN, "Queues included")).toBe(3);
    expect(metric(ADMIN, "Total visits (joins)")).toBe(16);
    expect(metric(ADMIN, "Different people")).toBe(6);
    expect(metric(ADMIN, "People served")).toBe(4);
    expect(metric(ADMIN, "Served rate (%)")).toBe(25);
    expect(metric(ADMIN, "Waiting now")).toBe(9);
    expect(metric(ADMIN, "Being served now")).toBe(1);
    expect(metric(ADMIN, "Busiest queue")).toBe("General Advising (8 joins)");
  });
  it("averages wait and service time over every visit, not per queue", () => {
    // e4 14, e17 10, e18 16, e22 8 and the person being served now (e23) 10 minutes
    expect(metric(OWNER, "Average wait (min)")).toBe(11.6);
    expect(metric(OWNER, "Average service time (min)")).toBe(18); // 21, 15, 24, 12
  });
  it("lists service details and activity per queue", () => {
    const q1 = report(OWNER, { type: "queues" }).rows.find((r) => r.queueId === "q1")!;
    expect(q1).toMatchObject({
      service: "General Advising",
      expectedMinutes: 15,
      priority: "MEDIUM",
      status: "OPEN",
      waitingNow: 5,
      totalJoined: 8,
      served: 2,
      cancelledOrRemoved: 1,
      avgWaitMinutes: 9,
      avgServiceMinutes: 13.5,
    });
  });
  it("lists users with their participation totals", () => {
    const sam = report(OWNER, { type: "users" }).rows.find((r) => r.email === "sam@example.com")!;
    expect(sam).toMatchObject({ visits: 4, completed: 1, cancelled: 1, removed: 1, active: 1, avgWaitMinutes: 14 });
  });
  it("lists every visit with wait and service minutes", () => {
    const rows = report(OWNER, { type: "history" }).rows;
    expect(rows.length).toBe(20);
    const e4 = rows.find((r) => r.entryId === "e4")!;
    expect(e4).toMatchObject({ userName: "Sam Student", service: "Financial Aid", status: "COMPLETED", waitMinutes: 14, serviceMinutes: 21 });
    const waiting = rows.find((r) => r.status === "WAITING")!;
    expect(waiting.waitMinutes).toBeNull();
  });
});

describe("filters", () => {
  it("keeps only visits joined inside the date range", () => {
    const rows = report(OWNER, { type: "history", from: "2026-09-25", to: "2026-09-30" }).rows;
    expect(rows.map((r) => r.userName)).toEqual(["Jordan Student", "Elena Student", "Sam Student"]);
  });
  it("applies the dates to the summary and the queue report too", () => {
    expect(metric(OWNER, "Total visits (joins)", { from: "2026-09-25", to: "2026-09-30" })).toBe(3);
    const q1 = report(OWNER, { type: "queues", from: "2026-09-25", to: "2026-09-30" }).rows.find((r) => r.queueId === "q1")!;
    expect(q1.totalJoined).toBe(1);
  });
  it("applies a one-sided range", () => {
    expect(report(OWNER, { type: "history", to: "2026-09-09" }).rows.length).toBe(1);
    expect(report(OWNER, { type: "history", from: "2026-10-05" }).rows.length).toBeGreaterThan(5);
  });
  it("shows queues with no activity as zero rows", () => {
    const rows = report(OWNER, { type: "queues", from: "2030-01-01" }).rows;
    expect(rows.length).toBe(5);
    expect(rows.every((r) => r.totalJoined === 0)).toBe(true);
  });
});

describe("an admin with no queues", () => {
  it("gets empty reports, not errors", () => {
    repo.insertUser({
      userId: "newadmin", name: "New Admin", email: "newadmin@example.com", authProvider: "GENERAL",
      role: "ADMIN", passwordHash: "a:b", createdAt: "2026-12-01T00:00:00Z",
    });
    for (const type of ["queues", "users", "history"]) expect(report("newadmin", { type }).rows).toEqual([]);
    expect(metric("newadmin", "People served")).toBe(0);
    expect(metric("newadmin", "Served rate (%)")).toBeNull();
    expect(metric("newadmin", "Average wait (min)")).toBeNull();
    expect(metric("newadmin", "Busiest queue")).toBe("None");
  });
});

describe("wait time uses the real time service started", () => {
  it("records served_at when the next person is served, and reports their wait", () => {
    joinQueue("u2", "q6"); // join after the demo visits so the new visit is easy to find
    const entry = repo.listEntriesByQueue("q6", ["WAITING"]).find((e) => e.userId === "u2")!;
    expect(entry.servedAt).toBeNull();
    repo.advanceQueue("q6"); // q6 has waiting people; the first in line starts being served
    const served = repo.listEntriesByQueue("q6", ["SERVING"])[0];
    expect(served.servedAt).toBeTruthy();
  });
  it("sets served_at once when an entry's status is changed to SERVING", () => {
    const e = repo.listEntriesByQueue("q1", ["WAITING"])[0];
    repo.setEntryStatus(e.entryId, "SERVING");
    const first = repo.findEntry(e.entryId)!.servedAt;
    expect(first).toBeTruthy();
    repo.setEntryStatus(e.entryId, "SERVING");
    expect(repo.findEntry(e.entryId)!.servedAt).toBe(first);
  });
});

describe("database upgrade and demo data", () => {
  it("adds served_at to a database made before the column existed", () => {
    const db = getDb();
    db.exec("ALTER TABLE queue_entry DROP COLUMN served_at");
    expect((db.prepare("PRAGMA table_info(queue_entry)").all() as any[]).some((c) => c.name === "served_at")).toBe(false);
    migrate(db);
    migrate(db); // running it again changes nothing
    expect((db.prepare("PRAGMA table_info(queue_entry)").all() as any[]).some((c) => c.name === "served_at")).toBe(true);
  });
  it("adds expires_at to the session table of an older database and clears old sessions", () => {
    const db = getDb();
    db.exec("DROP TABLE session");
    db.exec("CREATE TABLE session (token TEXT PRIMARY KEY, user_id TEXT NOT NULL, created_at TEXT NOT NULL)");
    db.prepare("INSERT INTO session VALUES ('old-token', 'u2', '2026-11-01T00:00:00Z')").run();
    migrate(db);
    migrate(db); // running it again changes nothing
    const cols = (db.prepare("PRAGMA table_info(session)").all() as any[]).map((c) => c.name);
    expect(cols).toContain("expires_at");
    expect((db.prepare("SELECT COUNT(*) AS n FROM session").get() as any).n).toBe(0);
    expect(repo.findUserBySession("old-token")).toBeNull();
  });
  it("makes up a start time only for finished and in-service demo visits", () => {
    expect(seedServedAt("2026-09-28T13:00:00", "2026-09-28T13:35:00", "COMPLETED")).toBe("2026-09-28T13:14:00");
    expect(seedServedAt("2026-10-05T08:30:00", null, "SERVING")).toBe("2026-10-05T08:40:00");
    expect(seedServedAt("2026-09-21T09:10:00", "2026-09-21T09:45:00", "CANCELLED")).toBeNull();
    expect(seedServedAt("2026-09-28T13:00:00Z", "2026-09-28T13:35:00Z", "COMPLETED")).toBe("2026-09-28T13:14:00Z");
  });
});

describe("GET /api/admin/reports", () => {
  it("returns JSON with columns, rows and the queues to filter by", async () => {
    const res = await reportsGet(as(ADMIN, "?type=queues"));
    expect(res.status).toBe(200);
    const data = (await json(res)).data;
    expect(data.type).toBe("queues");
    expect(data.columns[0]).toEqual({ key: "service", label: "Service" });
    expect(data.rows.length).toBe(3);
    expect(data.queues.length).toBe(3);
  });
  it("defaults to the summary", async () => {
    expect((await json(await reportsGet(as(ADMIN)))).data.type).toBe("summary");
  });
  it("downloads a CSV file", async () => {
    const res = await reportsGet(as(OWNER, "?type=history&format=csv"));
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toContain("text/csv");
    expect(res.headers.get("content-disposition")).toMatch(/^attachment; filename="queuesmart-history-\d{4}-\d{2}-\d{2}\.csv"$/);
    const bytes = new Uint8Array(await res.clone().arrayBuffer());
    expect([...bytes.slice(0, 3)]).toEqual([0xef, 0xbb, 0xbf]); // byte order mark so Excel reads it as UTF-8
    const text = await res.text(); // text() drops the byte order mark
    expect(text.startsWith("Name,Email,Service,Status,Joined,Started service,Ended,Wait (min),Service time (min)\r\n")).toBe(true);
    expect(text.trim().split("\r\n").length).toBe(21); // header plus 20 visits
  });
  it("keeps a malicious name from becoming a spreadsheet formula", () => {
    repo.updateProfile("u3", { fullName: '=HYPERLINK("http://evil.example")' });
    const csv = reportToCsv(report(OWNER, { type: "users" })).text;
    expect(csv).toContain(`"'=HYPERLINK(""http://evil.example"")"`);
  });
});
