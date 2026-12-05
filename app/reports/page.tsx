"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { apiRequest } from "@/app/lib/api";
import AppShell from "@/app/ui/AppShell";
import styles from "@/app/ui/reports/reports.module.css";

// Admin reports (Final Project). Pick a report and filters, see it on screen, download it as CSV.
// The data comes from GET /api/admin/reports (admins only, see docs/API.md).

type Column = { key: string; label: string };
type Cell = string | number | null;
type ReportData = {
  type: string;
  title: string;
  description: string;
  generatedAt: string;
  columns: Column[];
  rows: Record<string, Cell>[];
  queues: { queueId: string; name: string }[];
};

const REPORT_TYPES = [
  { value: "summary", label: "Usage summary" },
  { value: "queues", label: "Service and queue activity" },
  { value: "users", label: "Users and their participation" },
  { value: "history", label: "Visit history" },
];

const ISO_DATE_TIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/;

function formatCell(value: Cell): string {
  if (value === null || value === undefined || value === "") return "–";
  if (typeof value === "string" && ISO_DATE_TIME.test(value)) {
    return new Date(value).toLocaleString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
      hour: "numeric",
      minute: "2-digit",
    });
  }
  return String(value);
}

export default function ReportsPage() {
  const [type, setType] = useState("summary");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [queueId, setQueueId] = useState("");
  const [queueOptions, setQueueOptions] = useState<ReportData["queues"]>([]);
  // The answer is stored together with the query it belongs to. While the stored query
  // differs from the current one, a newer request is still on its way, so we show "loading".
  const [answer, setAnswer] = useState<{
    query: string;
    status: "ready" | "login" | "forbidden" | "error";
    report?: ReportData;
    message?: string;
  } | null>(null);

  // The same filters build both the on-screen request and the CSV download link.
  const query = useMemo(() => {
    const params = new URLSearchParams({ type });
    if (from) params.set("from", from);
    if (to) params.set("to", to);
    if (queueId) params.set("queueId", queueId);
    return params.toString();
  }, [type, from, to, queueId]);

  useEffect(() => {
    let cancelled = false;
    apiRequest<ReportData>(`/api/admin/reports?${query}`, "GET").then((result) => {
      if (cancelled) return;
      if (result.ok && result.data) {
        setQueueOptions(result.data.queues);
        setAnswer({ query, status: "ready", report: result.data });
      } else if (result.status === 401) {
        setAnswer({ query, status: "login" });
      } else if (result.status === 403 && !queueId) {
        setAnswer({ query, status: "forbidden" });
      } else {
        setAnswer({ query, status: "error", message: result.message ?? "Could not load the report." });
      }
    });
    return () => {
      cancelled = true;
    };
  }, [query, queueId]);

  const current = answer && answer.query === query ? answer : null;
  const status = current ? current.status : "loading";
  const report = current?.report ?? null;
  const message = current?.message ?? "";

  const dateOrderWrong = from !== "" && to !== "" && from > to;

  return (
    <AppShell>
    <main className={styles["reports"]}>
      <header className={styles["reports__header"]}>
        <Link href="/admin-dashboard" className={styles["reports__back"]}>
          ← Back to dashboard
        </Link>
        <h1 className={styles["reports__title"]}>Reports</h1>
        <p className={styles["reports__subtitle"]}>
          See how your queues are being used and download the data as a CSV file.
        </p>
      </header>

      <section className={styles["reports__controls"]} aria-label="Report options">
        <label className={styles["reports__field"]}>
          <span className={styles["reports__label"]}>Report</span>
          <select className={styles["reports__input"]} value={type} onChange={(e) => setType(e.target.value)}>
            {REPORT_TYPES.map((t) => (
              <option key={t.value} value={t.value}>
                {t.label}
              </option>
            ))}
          </select>
        </label>
        <label className={styles["reports__field"]}>
          <span className={styles["reports__label"]}>Queue</span>
          <select className={styles["reports__input"]} value={queueId} onChange={(e) => setQueueId(e.target.value)}>
            <option value="">All my queues</option>
            {queueOptions.map((q) => (
              <option key={q.queueId} value={q.queueId}>
                {q.name}
              </option>
            ))}
          </select>
        </label>
        <label className={styles["reports__field"]}>
          <span className={styles["reports__label"]}>Joined from</span>
          <input className={styles["reports__input"]} type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
        </label>
        <label className={styles["reports__field"]}>
          <span className={styles["reports__label"]}>Joined to</span>
          <input className={styles["reports__input"]} type="date" value={to} onChange={(e) => setTo(e.target.value)} />
        </label>
        <div className={styles["reports__actions"]}>
          <button
            type="button"
            className={`${styles["reports__button"]} ${styles["reports__button--secondary"]}`}
            onClick={() => {
              setFrom("");
              setTo("");
              setQueueId("");
            }}
          >
            Clear filters
          </button>
          {(["csv", "pdf"] as const).map((format) =>
            status === "ready" && !dateOrderWrong ? (
              <a
                key={format}
                className={`${styles["reports__button"]} ${styles["reports__button--primary"]}`}
                href={`/api/admin/reports?${query}&format=${format}`}
                download
              >
                Download {format.toUpperCase()}
              </a>
            ) : (
              <span
                key={format}
                className={`${styles["reports__button"]} ${styles["reports__button--primary"]} ${styles["reports__button--disabled"]}`}
                aria-disabled="true"
              >
                Download {format.toUpperCase()}
              </span>
            ),
          )}
        </div>
      </section>

      <div aria-live="polite">
        {dateOrderWrong && <p className={styles["reports__notice"]}>“Joined to” must be on or after “Joined from”.</p>}
        {status === "loading" && <p className={styles["reports__notice"]}>Loading report…</p>}
        {status === "login" && (
          <p className={styles["reports__notice"]}>
            Please <Link href="/registration">log in</Link> with an administrator account to view reports.
          </p>
        )}
        {status === "forbidden" && <p className={styles["reports__notice"]}>Only administrators can view reports.</p>}
        {status === "error" && !dateOrderWrong && <p className={styles["reports__notice"]}>{message}</p>}
      </div>

      {status === "ready" && report && (
        <section className={styles["reports__result"]}>
          <h2 className={styles["reports__result-title"]}>{report.title}</h2>
          <p className={styles["reports__result-text"]}>{report.description}</p>
          <p className={styles["reports__meta"]}>
            {report.rows.length} {report.rows.length === 1 ? "row" : "rows"} · generated{" "}
            {formatCell(report.generatedAt)}
          </p>
          {report.rows.length === 0 ? (
            <p className={styles["reports__notice"]}>No data matches these filters.</p>
          ) : (
            <div className={styles["reports__card"]}>
              <table className={styles["reports__table"]}>
                <thead>
                  <tr>
                    {report.columns.map((c) => (
                      <th key={c.key} className={styles["reports__th"]} scope="col">
                        {c.label}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {report.rows.map((row, i) => (
                    <tr key={i} className={styles["reports__row"]}>
                      {report.columns.map((c) => (
                        <td key={c.key} className={styles["reports__td"]}>
                          {formatCell(row[c.key])}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}
    </main>
    </AppShell>
  );
}
