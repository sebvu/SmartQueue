"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { apiRequest } from "@/app/lib/api";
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
  queues: { queueId: string; name: string; orgId: string }[];
  organizations: { orgId: string; name: string }[];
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

export default function PageClient() {
  const [type, setType] = useState("summary");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [organizationId, setOrganizationId] = useState("");
  const [organizationOptions, setOrganizationOptions] = useState<ReportData["organizations"]>([]);
  const [queueId, setQueueId] = useState("");
  const [queueOptions, setQueueOptions] = useState<ReportData["queues"]>([]);
  // The first response may pick the only organization once; later responses leave the choice alone.
  const autoSelectedOrganization = useRef(false);
  // The answer is stored together with the query it belongs to. While the stored query
  // differs from the current one, a newer request is still on its way, so we show "loading".
  const [answer, setAnswer] = useState<{
    query: string;
    status: "ready" | "login" | "forbidden" | "error";
    report?: ReportData;
    message?: string;
  } | null>(null);

  // A selected organization that vanished from the option list falls back to "All organizations".
  const activeOrganizationId =
    organizationId && organizationOptions.some((o) => o.orgId === organizationId) ? organizationId : "";

  // The same filters build both the on-screen request and the CSV download link.
  const query = useMemo(() => {
    const params = new URLSearchParams({ type });
    if (from) params.set("from", from);
    if (to) params.set("to", to);
    if (activeOrganizationId) params.set("orgId", activeOrganizationId);
    if (queueId) params.set("queueId", queueId);
    return params.toString();
  }, [type, from, to, activeOrganizationId, queueId]);

  useEffect(() => {
    let cancelled = false;
    apiRequest<ReportData>(`/api/admin/reports?${query}`, "GET").then((result) => {
      if (cancelled) return;
      if (result.ok && result.data) {
        const returnedOrganizations = result.data.organizations;
        // A report scoped to one organization only returns that organization. Merge it into the
        // known options instead of replacing them, so a multi-organization admin keeps the rest.
        setOrganizationOptions((prev) => {
          // Unscoped responses carry the authoritative full list, so they replace it; scoped ones
          // only carry the chosen organization, so they merge into what is already known.
          const merged = new Map(organizationId ? prev.map((o) => [o.orgId, o]) : []);
          for (const organization of returnedOrganizations) merged.set(organization.orgId, organization);
          return [...merged.values()];
        });
        setQueueOptions(result.data.queues);
        if (!autoSelectedOrganization.current && returnedOrganizations.length === 1) {
          autoSelectedOrganization.current = true;
          setOrganizationId(returnedOrganizations[0].orgId);
        }
        setAnswer({ query, status: "ready", report: result.data });
      } else if (result.status === 401) {
        setAnswer({ query, status: "login" });
      } else if (result.status === 403 && !queueId && !activeOrganizationId) {
        setAnswer({ query, status: "forbidden" });
      } else {
        // A scoped request answers 403 when the scope is no longer reportable and 404 when it is
        // gone. Drop the dead part and pair the message with the retry query so it stays on screen
        // while the retry runs: a dead queue falls back to the organization, and a dead organization
        // falls back to the unscoped report. The state change re-runs the effect.
        let answerQuery = query;
        if ((result.status === 403 || result.status === 404) && queueId) {
          const retry = new URLSearchParams(query);
          retry.delete("queueId");
          setQueueId("");
          answerQuery = retry.toString();
        } else if ((result.status === 403 || result.status === 404) && activeOrganizationId) {
          const retry = new URLSearchParams(query);
          retry.delete("orgId");
          retry.delete("queueId");
          setOrganizationOptions((prev) => prev.filter((o) => o.orgId !== activeOrganizationId));
          setOrganizationId("");
          setQueueId("");
          answerQuery = retry.toString();
        }
        setAnswer({ query: answerQuery, status: "error", message: result.message ?? "Could not load the report." });
      }
    });
    return () => {
      cancelled = true;
    };
  }, [query, organizationId, queueId, activeOrganizationId]);

  const current = answer && answer.query === query ? answer : null;
  const status = current ? current.status : "loading";
  const report = current?.report ?? null;
  const message = current?.message ?? "";

  const dateOrderWrong = from !== "" && to !== "" && from > to;
  const visibleQueues = activeOrganizationId ? queueOptions.filter((q) => q.orgId === activeOrganizationId) : queueOptions;
  const noQueues = report !== null && report.queues.length === 0;

  return (
    <main className={styles["reports"]}>
      <header className={styles["reports__header"]}>
        <Link href="/admin-dashboard" className={styles["reports__back"]}>
          ← Back to dashboard
        </Link>
        <h1 className={styles["reports__title"]}>Reports</h1>
        <p className={styles["reports__subtitle"]}>
          See how one queue or a whole organization is being used and download the data as a CSV file.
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
          <span className={styles["reports__label"]}>Organization</span>
          <select
            className={styles["reports__input"]}
            value={activeOrganizationId}
            disabled={organizationOptions.length === 0}
            onChange={(e) => {
              setOrganizationId(e.target.value);
              setQueueId("");
            }}
          >
            <option value="">All my organizations</option>
            {organizationOptions.map((o) => (
              <option key={o.orgId} value={o.orgId}>
                {o.name}
              </option>
            ))}
          </select>
        </label>
        <label className={styles["reports__field"]}>
          <span className={styles["reports__label"]}>Queue</span>
          <select
            className={styles["reports__input"]}
            value={queueId}
            disabled={visibleQueues.length === 0}
            onChange={(e) => setQueueId(e.target.value)}
          >
            <option value="">{activeOrganizationId ? "All queues" : "All my queues"}</option>
            {visibleQueues.map((q) => (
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
              setOrganizationId("");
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
            Please <Link href="/registration">log in</Link> to view reports.
          </p>
        )}
        {status === "forbidden" && <p className={styles["reports__notice"]}>Reports are available to organization owners and queue admins.</p>}
        {status === "error" && !dateOrderWrong && <p className={styles["reports__notice"]}>{message}</p>}
      </div>

      {status === "ready" && report && noQueues && (
        <p className={styles["reports__notice"]}>
          {report.organizations.length === 0 ? (
            <>
              You do not have an organization yet.{" "}
              <Link href="/admin-dashboard">Create an organization and a queue</Link> to start reporting.
            </>
          ) : (
            <>
              This organization has no queues yet.{" "}
              <Link href="/admin-dashboard">Create a queue</Link> to start reporting.
            </>
          )}
        </p>
      )}

      {status === "ready" && report && !noQueues && (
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
  );
}
