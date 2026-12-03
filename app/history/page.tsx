"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { apiRequest } from "@/app/lib/api";
import { apiErrorMessage } from "@/app/ui/apiError";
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

type HistoryStatus = "loading" | "ready" | "signed-out" | "error";

export default function HistoryPage() {
  const [history, setHistory] = useState<HistoryItem[]>([]);
  const [status, setStatus] = useState<HistoryStatus>("loading");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  const retry = useCallback(() => {
    setReloadKey((key) => key + 1);
  }, []);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      setStatus("loading");
      setErrorMessage(null);

      const result = await apiRequest<ApiHistoryItem[]>("/api/me/history", "GET");

      if (cancelled) return;

      // A 401 means the session expired; keep it distinct from a real failure
      // and from the legitimate "no visits yet" empty state.
      if (result.status === 401) {
        setHistory([]);
        setStatus("signed-out");
        return;
      }

      if (!result.ok) {
        setHistory([]);
        setStatus("error");
        setErrorMessage(
          apiErrorMessage(result, "Could not load your history. Please try again."),
        );
        return;
      }

      setHistory((result.data ?? []).map(toHistoryItem));
      setStatus("ready");
    }

    void load();

    return () => {
      cancelled = true;
    };
  }, [reloadKey]);

  // Newest first. ISO dates sort correctly as strings.
  const items = [...history].sort((a, b) => b.date.localeCompare(a.date));
  const servedCount = items.filter((item) => item.outcome === "served").length;

  const summary =
    status === "loading"
      ? "Loading your visits..."
      : status === "signed-out"
        ? "Sign in to see your visits"
        : status === "error"
          ? "History unavailable"
          : items.length === 0
            ? "No past visits"
            : `${items.length} ${items.length === 1 ? "visit" : "visits"}, ${servedCount} served`;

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
            aria-live="polite"
          >
            {summary}
          </p>
        </header>

        {status === "error" && (
          <div className={styles["history__error-banner"]} role="alert">
            <p
              className={`${styles["history__error-text"]} ${styles["history__error-text--context-sm"]}`}
            >
              {errorMessage ?? "History could not be loaded."}
            </p>
            <button
              type="button"
              className="button button--secondary"
              onClick={retry}
            >
              Try again
            </button>
          </div>
        )}

        {status === "loading" ? (
          <div className={`card ${styles["history__card"]}`}>
            <div className={styles["history__skeleton"]} role="status" aria-live="polite">
              <span
                className={`${styles["history__skeleton-line"]} ${styles["history__skeleton-line--short"]}`}
                aria-hidden="true"
              />
              <span className={styles["history__skeleton-line"]} aria-hidden="true" />
              <span
                className={`${styles["history__skeleton-line"]} ${styles["history__skeleton-line--wide"]}`}
                aria-hidden="true"
              />
              <span className={styles["history__sr-only"]}>
                Loading your history...
              </span>
            </div>
          </div>
        ) : status === "signed-out" ? (
          <section className={`empty-state ${styles["history__empty"]}`}>
            <h2
              className={`${styles["history__empty-title"]} ${styles["history__empty-title--context-md"]}`}
            >
              You&apos;re signed out
            </h2>
            <p
              className={`${styles["history__empty-text"]} ${styles["history__empty-text--context-sm"]}`}
            >
              Sign in to see the queues you&apos;ve joined in the past.
            </p>
            <Link
              href="/registration"
              className={`button button--primary ${styles["history__empty-link"]}`}
            >
              Sign in
            </Link>
          </section>
        ) : status === "error" ? (
          <section className={`empty-state ${styles["history__empty"]}`}>
            <h2
              className={`${styles["history__empty-title"]} ${styles["history__empty-title--context-md"]}`}
            >
              Couldn&apos;t load history
            </h2>
            <p
              className={`${styles["history__empty-text"]} ${styles["history__empty-text--context-sm"]}`}
            >
              Your past visits reappear once the connection is back.
            </p>
          </section>
        ) : items.length === 0 ? (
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
