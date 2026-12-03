"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { mockHistory } from "@/app/lib/mockData";
import { apiGet } from "@/app/lib/api";
import { toHistoryItem, type ApiHistoryItem } from "@/app/lib/apiMappers";
import type { HistoryItem } from "@/app/lib/types";
import styles from "@/app/ui/history/history.module.css";

const OUTCOME_LABELS: Record<HistoryItem["outcome"], string> = {
  served: "Served",
  left: "Left the queue",
  removed: "Removed by staff",
};

const OUTCOME_BADGE: Record<HistoryItem["outcome"], string> = {
  served: "badge--success",
  left: "badge--warning",
  removed: "badge--error",
};

const OUTCOME_DOT: Record<HistoryItem["outcome"], string> = {
  served: styles["history__dot--served"],
  left: styles["history__dot--left"],
  removed: styles["history__dot--removed"],
};

// History dates are plain "YYYY-MM-DD" strings. Parsing them directly treats them
// as UTC and can show the day before in US time zones, so parse as a local date.
function formatDate(date: string): string {
  return new Date(`${date}T00:00:00`).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

export default function HistoryPage() {
  // Start with the sample data, then replace it with the signed-in user's real history.
  const [history, setHistory] = useState<HistoryItem[]>(mockHistory);

  useEffect(() => {
    let cancelled = false;
    apiGet<ApiHistoryItem[]>("/api/me/history").then((data) => {
      if (!cancelled && data) setHistory(data.map(toHistoryItem));
    });
    return () => {
      cancelled = true;
    };
  }, []);

  // Newest first. ISO dates sort correctly as strings.
  const items = [...history].sort((a, b) => b.date.localeCompare(a.date));
  const servedCount = items.filter((item) => item.outcome === "served").length;

  return (
    <>
      <main className={`page ${styles.history}`}>
        <header className={`page__header ${styles["history__header"]}`}>
          <h1
            className={`page__title ${styles["history__title"]} ${styles["history__title--context-xxl"]}`}
          >
            History
          </h1>
          <p
            className={`page__subtitle ${styles["history__summary"]} ${styles["history__summary--context-sm"]}`}
          >
            {items.length === 0
              ? "No past visits"
              : `${items.length} ${items.length === 1 ? "visit" : "visits"}, ${servedCount} served`}
          </p>
        </header>

        {items.length === 0 ? (
          <section className={`empty-state ${styles["history__empty"]}`}>
            <h2
              className={`${styles["history__empty-title"]} ${styles["history__empty-title--context-md"]}`}
            >
              No history yet
            </h2>
            <p
              className={`${styles["history__empty-text"]} ${styles["history__empty-text--context-sm"]}`}
            >
              Once you&apos;ve joined a queue, your past visits will show up here.
            </p>
            <Link
              href="/user-dashboard"
              className={`button button--secondary ${styles["history__empty-link"]}`}
            >
              Go to dashboard
            </Link>
          </section>
        ) : (
          <div className={`card ${styles["history__card"]}`}>
            <table className={styles["history__table"]}>
              <caption className={styles["history__sr-only"]}>
                Past queue visits, newest first
              </caption>
              <thead>
                <tr>
                  <th
                    scope="col"
                    className={`${styles["history__th"]} ${styles["history__th--context-xs"]}`}
                  >
                    Date
                  </th>
                  <th
                    scope="col"
                    className={`${styles["history__th"]} ${styles["history__th--context-xs"]}`}
                  >
                    Service
                  </th>
                  <th
                    scope="col"
                    className={`${styles["history__th"]} ${styles["history__th--context-xs"]}`}
                  >
                    Outcome
                  </th>
                </tr>
              </thead>
              <tbody>
                {items.map((item) => (
                  <tr key={item.id} className={styles["history__row"]}>
                    <td
                      className={`${styles["history__date"]} ${styles["history__date--context-sm"]}`}
                    >
                      <time dateTime={item.date}>{formatDate(item.date)}</time>
                    </td>
                    <td
                      className={`${styles["history__service"]} ${styles["history__service--context-sm"]}`}
                    >
                      {item.serviceName}
                    </td>
                    <td className={styles["history__outcome-cell"]}>
                      <span
                        className={`badge ${styles["history__badge"]} ${OUTCOME_BADGE[item.outcome]}`}
                      >
                        <span
                          className={`${styles["history__dot"]} ${OUTCOME_DOT[item.outcome]}`}
                          aria-hidden="true"
                        />
                        {OUTCOME_LABELS[item.outcome]}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </main>
    </>
  );
}
