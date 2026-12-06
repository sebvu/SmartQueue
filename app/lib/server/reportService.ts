import { getAdminQueueIds, getOwnedOrgIds } from "./access";
import { toCsv, type CsvCell, type CsvColumn } from "./csv";
import { ApiError } from "./http";
import * as repo from "./repo";
import * as queries from "./reportQueries";
import type { Queue, User } from "./types";

// Reports for administrators (Final Project). Who can see what:
//   - only accounts with the ADMIN role
//   - only queues they own (through their organization) or have admin permission for

export const REPORT_TYPES = ["summary", "queues", "users", "history"] as const;
export type ReportType = (typeof REPORT_TYPES)[number];

export type ReportParams = {
  type?: string | null;
  from?: string | null; // YYYY-MM-DD, first day to include (by join date)
  to?: string | null; // YYYY-MM-DD, last day to include
  queueId?: string | null;
};

export type Report = {
  type: ReportType;
  title: string;
  description: string;
  generatedAt: string;
  filters: { from: string | null; to: string | null; queueId: string | null };
  columns: CsvColumn[];
  rows: Record<string, CsvCell>[];
  queues: { queueId: string; name: string }[]; // the queues this admin can filter by
};

export const TITLES: Record<ReportType, { title: string; description: string }> = {
  summary: {
    title: "Usage summary",
    description: "Totals and averages across the selected queues: how many people joined, were served, and how long they waited.",
  },
  queues: {
    title: "Service and queue activity",
    description: "One row per queue with its service details, what is happening now, and how it has been used.",
  },
  users: {
    title: "Users and their queue participation",
    description: "One row per person who joined these queues, with their visit totals.",
  },
  history: {
    title: "Visit history",
    description: "One row per visit: who joined which service, when, and how it ended.",
  },
};

const COLUMNS: Record<Exclude<ReportType, "summary">, CsvColumn[]> = {
  queues: [
    { key: "service", label: "Service" },
    { key: "description", label: "Description" },
    { key: "organization", label: "Organization" },
    { key: "expectedMinutes", label: "Expected duration (min)" },
    { key: "priority", label: "Priority" },
    { key: "status", label: "Queue status" },
    { key: "maxCapacity", label: "Max capacity" },
    { key: "waitingNow", label: "Waiting now" },
    { key: "servingNow", label: "Being served now" },
    { key: "totalJoined", label: "Total joined" },
    { key: "served", label: "Served" },
    { key: "cancelledOrRemoved", label: "Cancelled or removed" },
    { key: "avgWaitMinutes", label: "Avg wait (min)" },
    { key: "avgServiceMinutes", label: "Avg service time (min)" },
  ],
  users: [
    { key: "userName", label: "Name" },
    { key: "email", label: "Email" },
    { key: "role", label: "Account role" },
    { key: "visits", label: "Visits" },
    { key: "completed", label: "Served" },
    { key: "cancelled", label: "Cancelled" },
    { key: "removed", label: "Removed" },
    { key: "active", label: "Active now" },
    { key: "firstVisit", label: "First visit" },
    { key: "lastVisit", label: "Last visit" },
    { key: "avgWaitMinutes", label: "Avg wait (min)" },
  ],
  history: [
    { key: "userName", label: "Name" },
    { key: "email", label: "Email" },
    { key: "service", label: "Service" },
    { key: "status", label: "Status" },
    { key: "joinedAt", label: "Joined" },
    { key: "servedAt", label: "Started service" },
    { key: "endedAt", label: "Ended" },
    { key: "waitMinutes", label: "Wait (min)" },
    { key: "serviceMinutes", label: "Service time (min)" },
  ],
};

const SUMMARY_COLUMNS: CsvColumn[] = [
  { key: "metric", label: "Measure" },
  { key: "value", label: "Value" },
];

// Queues this admin may report on: queues of organizations they own, plus queues they have admin permission for.
export async function reportableQueues(user: User): Promise<Queue[]> {
  const ownedOrgs = await getOwnedOrgIds(user.userId);
  const adminQueues = await getAdminQueueIds(user.userId);
  return (await repo.listQueues()).filter((q) => ownedOrgs.includes(q.orgId) || adminQueues.includes(q.queueId));
}

function isRealDate(text: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) return false;
  const parsed = new Date(`${text}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === text;
}

function rounded(value: number, digits = 1): number {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}

function summaryRows(
  queueRows: queries.QueueActivityRow[],
  userCount: number,
  averages: { avgWaitMinutes: number | null; avgServiceMinutes: number | null }
): Record<string, CsvCell>[] {
  const sum = (pick: (r: queries.QueueActivityRow) => number) => queueRows.reduce((n, r) => n + pick(r), 0);
  const joined = sum((r) => r.totalJoined);
  const served = sum((r) => r.served);
  const busiest = [...queueRows].sort((a, b) => b.totalJoined - a.totalJoined)[0];
  return [
    { metric: "Queues included", value: queueRows.length },
    { metric: "Total visits (joins)", value: joined },
    { metric: "Different people", value: userCount },
    { metric: "People served", value: served },
    { metric: "Cancelled or removed", value: sum((r) => r.cancelledOrRemoved) },
    { metric: "Served rate (%)", value: joined === 0 ? null : rounded((served / joined) * 100) },
    { metric: "Waiting now", value: sum((r) => r.waitingNow) },
    { metric: "Being served now", value: sum((r) => r.servingNow) },
    { metric: "Average wait (min)", value: averages.avgWaitMinutes },
    { metric: "Average service time (min)", value: averages.avgServiceMinutes },
    { metric: "Busiest queue", value: busiest && busiest.totalJoined > 0 ? `${busiest.service} (${busiest.totalJoined} joins)` : "None" },
  ];
}

export async function generateReport(user: User, params: ReportParams): Promise<Report> {
  // Owners and queue admins can see reports for their queues (accounts with the ADMIN role too).
  if (user.role !== "ADMIN" && (await reportableQueues(user)).length === 0) {
    throw new ApiError(403, "FORBIDDEN", "Only administrators and owners can view reports.");
  }

  const fields: Record<string, string> = {};
  const type = (params.type || "summary") as ReportType;
  if (!REPORT_TYPES.includes(type)) fields.type = `Type must be one of: ${REPORT_TYPES.join(", ")}.`;
  const from = params.from || null;
  const to = params.to || null;
  if (from && !isRealDate(from)) fields.from = "From must be a date like 2026-12-01.";
  if (to && !isRealDate(to)) fields.to = "To must be a date like 2026-12-31.";
  if (!fields.from && !fields.to && from && to && from > to) fields.to = "To must be on or after From.";
  if (Object.keys(fields).length > 0) {
    throw new ApiError(400, "VALIDATION_ERROR", "Some fields are invalid.", fields);
  }

  const allowed = await reportableQueues(user);
  const queueId = params.queueId || null;
  if (queueId && !allowed.some((q) => q.queueId === queueId)) {
    if (!(await repo.findQueue(queueId))) throw new ApiError(404, "NOT_FOUND", "Queue not found.");
    throw new ApiError(403, "FORBIDDEN", "You do not have access to that queue's reports.");
  }
  const queueIds = queueId ? [queueId] : allowed.map((q) => q.queueId);
  const filters = { from: from ?? undefined, to: to ?? undefined };

  let columns: CsvColumn[];
  let rows: Record<string, CsvCell>[];
  if (type === "summary") {
    columns = SUMMARY_COLUMNS;
    rows = summaryRows(
      await queries.queueActivityRows(queueIds, filters),
      (await queries.userRows(queueIds, filters)).length,
      await queries.overallAverages(queueIds, filters)
    );
  } else {
    columns = COLUMNS[type];
    rows =
      type === "queues"
        ? await queries.queueActivityRows(queueIds, filters)
        : type === "users"
          ? await queries.userRows(queueIds, filters)
          : await queries.historyRows(queueIds, filters);
  }

  return {
    type,
    ...TITLES[type],
    generatedAt: new Date().toISOString(),
    filters: { from, to, queueId },
    columns,
    rows,
    queues: allowed.map((q) => ({ queueId: q.queueId, name: q.name })),
  };
}

// The same report as CSV text, plus a file name for the download.
export function reportToCsv(report: Report): { filename: string; text: string } {
  return {
    filename: `queuesmart-${report.type}-${report.generatedAt.slice(0, 10)}.csv`,
    text: toCsv(report.columns, report.rows),
  };
}
