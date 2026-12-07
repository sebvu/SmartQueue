import { getDb } from "./db";

// Read-only queries for the reporting module (Final Project). They only SELECT, never change data,
// and they live in their own file so the reports do not touch repo.ts.
// Every query is limited to `queueIds`, the queues the signed-in admin is allowed to see.
//
// Wait time = served_at minus joined_at (only for visits that reached SERVING).
// Service time = ended_at minus served_at (only for COMPLETED visits).

export type ReportFilters = { from?: string; to?: string }; // dates as YYYY-MM-DD, compared with joined_at

const ACTIVE = "('PENDING_APPROVAL', 'WAITLISTED', 'WAITING', 'FIRST_IN_LINE', 'SERVING', 'VERIFIED')";
const WAIT = "CASE WHEN e.served_at IS NOT NULL THEN (julianday(e.served_at) - julianday(e.joined_at)) * 1440 END";
const SERVICE =
  "CASE WHEN e.status = 'COMPLETED' AND e.served_at IS NOT NULL AND e.ended_at IS NOT NULL " +
  "THEN (julianday(e.ended_at) - julianday(e.served_at)) * 1440 END";

type Part = { sql: string; params: string[] };

function dateFilter(filters: ReportFilters): Part {
  const sql: string[] = [];
  const params: string[] = [];
  if (filters.from) {
    sql.push("substr(e.joined_at, 1, 10) >= ?");
    params.push(filters.from);
  }
  if (filters.to) {
    sql.push("substr(e.joined_at, 1, 10) <= ?");
    params.push(filters.to);
  }
  return { sql: sql.map((s) => ` AND ${s}`).join(""), params };
}

function marks(values: readonly unknown[]): string {
  return values.map(() => "?").join(", ");
}

export type HistoryRow = {
  entryId: string;
  userName: string;
  email: string;
  service: string;
  status: string;
  joinedAt: string;
  servedAt: string | null;
  endedAt: string | null;
  waitMinutes: number | null;
  serviceMinutes: number | null;
};

// One row per visit: who joined which service, when, and how it ended.
export async function historyRows(queueIds: string[], filters: ReportFilters): Promise<HistoryRow[]> {
  if (queueIds.length === 0) return [];
  const date = dateFilter(filters);
  return (await getDb()
    .prepare(
      `SELECT e.entry_id AS entryId, p.full_name AS userName, c.email AS email, s.name AS service,
              e.status AS status, e.joined_at AS joinedAt, e.served_at AS servedAt, e.ended_at AS endedAt,
              ROUND(${WAIT}, 1) AS waitMinutes, ROUND(${SERVICE}, 1) AS serviceMinutes
       FROM queue_entry e
       JOIN queue q ON q.queue_id = e.queue_id AND q.deleted_at IS NULL
       JOIN service s ON s.service_id = q.service_id
       JOIN user_credentials c ON c.user_id = e.user_id
       JOIN user_profile p ON p.user_id = e.user_id
       WHERE e.queue_id IN (${marks(queueIds)})${date.sql}
       ORDER BY e.joined_at DESC, e.entry_id`
    )
    .all(...queueIds, ...date.params)) as HistoryRow[];
}

export type UserRow = {
  userId: string;
  userName: string;
  email: string;
  role: string;
  visits: number;
  completed: number;
  cancelled: number;
  removed: number;
  active: number;
  firstVisit: string;
  lastVisit: string;
  avgWaitMinutes: number | null;
};

// One row per user who has visited these queues, with totals for their participation.
export async function userRows(queueIds: string[], filters: ReportFilters): Promise<UserRow[]> {
  if (queueIds.length === 0) return [];
  const date = dateFilter(filters);
  return (await getDb()
    .prepare(
      `SELECT c.user_id AS userId, p.full_name AS userName, c.email AS email, c.role AS role,
              COUNT(e.entry_id) AS visits,
              SUM(e.status = 'COMPLETED') AS completed,
              SUM(e.status = 'CANCELLED') AS cancelled,
              SUM(e.status = 'REMOVED') AS removed,
              SUM(e.status IN ${ACTIVE}) AS active,
              MIN(e.joined_at) AS firstVisit, MAX(e.joined_at) AS lastVisit,
              ROUND(AVG(${WAIT}), 1) AS avgWaitMinutes
       FROM queue_entry e
       JOIN user_credentials c ON c.user_id = e.user_id
       JOIN user_profile p ON p.user_id = e.user_id
       WHERE e.queue_id IN (${marks(queueIds)})${date.sql}
       GROUP BY c.user_id
       ORDER BY visits DESC, userName`
    )
    .all(...queueIds, ...date.params)) as UserRow[];
}

export type QueueActivityRow = {
  queueId: string;
  service: string;
  description: string;
  organization: string;
  expectedMinutes: number;
  priority: string;
  status: string;
  maxCapacity: number;
  waitingNow: number;
  servingNow: number;
  totalJoined: number;
  served: number;
  cancelledOrRemoved: number;
  avgWaitMinutes: number | null;
  avgServiceMinutes: number | null;
};

// One row per queue (including queues nobody has joined) with its service details and activity.
export async function queueActivityRows(queueIds: string[], filters: ReportFilters): Promise<QueueActivityRow[]> {
  if (queueIds.length === 0) return [];
  const date = dateFilter(filters);
  return (await getDb()
    .prepare(
      `SELECT q.queue_id AS queueId, s.name AS service, s.description AS description, o.name AS organization,
              s.expected_duration_minutes AS expectedMinutes, s.priority_level AS priority,
              q.status AS status, q.max_capacity AS maxCapacity,
              COALESCE(SUM(e.status = 'WAITING'), 0) AS waitingNow,
              COALESCE(SUM(e.status = 'SERVING'), 0) AS servingNow,
              COUNT(e.entry_id) AS totalJoined,
              COALESCE(SUM(e.status = 'COMPLETED'), 0) AS served,
              COALESCE(SUM(e.status IN ('CANCELLED', 'REMOVED')), 0) AS cancelledOrRemoved,
              ROUND(AVG(${WAIT}), 1) AS avgWaitMinutes,
              ROUND(AVG(${SERVICE}), 1) AS avgServiceMinutes
       FROM queue q
       JOIN service s ON s.service_id = q.service_id
       JOIN organization o ON o.org_id = s.org_id AND o.deleted_at IS NULL
       LEFT JOIN queue_entry e ON e.queue_id = q.queue_id${date.sql}
       WHERE q.queue_id IN (${marks(queueIds)}) AND q.deleted_at IS NULL
       GROUP BY q.queue_id
       ORDER BY s.name`
    )
    .all(...date.params, ...queueIds)) as QueueActivityRow[];
}

// Averages over every visit in range (not an average of per-queue averages).
export async function overallAverages(
  queueIds: string[],
  filters: ReportFilters
): Promise<{ avgWaitMinutes: number | null; avgServiceMinutes: number | null }> {
  if (queueIds.length === 0) return { avgWaitMinutes: null, avgServiceMinutes: null };
  const date = dateFilter(filters);
  return (await getDb()
    .prepare(
      `SELECT ROUND(AVG(${WAIT}), 1) AS avgWaitMinutes, ROUND(AVG(${SERVICE}), 1) AS avgServiceMinutes
       FROM queue_entry e
       WHERE e.queue_id IN (${marks(queueIds)})${date.sql}`
    )
    .get(...queueIds, ...date.params)) as { avgWaitMinutes: number | null; avgServiceMinutes: number | null };
}