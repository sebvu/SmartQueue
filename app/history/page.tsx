"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { mockHistory } from "@/app/lib/mockData";
import { apiGet } from "@/app/lib/api";
import { toHistoryItem, type ApiHistoryItem } from "@/app/lib/apiMappers";
import type { HistoryItem } from "@/app/lib/types";
import AppShell from "@/app/ui/AppShell";
import Skeleton from "@/app/ui/Skeleton";
import styles from "@/app/ui/history/history.module.css";

const OUTCOME_LABELS: Record<HistoryItem["outcome"], string> = {
  served: "Served",
  left: "Left the queue",
  removed: "Removed by staff",
};

const OUTCOME_CLASS: Record<HistoryItem["outcome"], string> = {
  served: styles["history__item--served"],
  left: styles["history__item--left"],
  removed: styles["history__item--removed"],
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

type LoadState = "loading" | "ready" | "sample";

export default function HistoryPage() {
  // Load into a skeleton; only fall back to the sample data when the request fails.
  const [history, setHistory] = useState<HistoryItem[]>([]);
  const [load, setLoad] = useState<LoadState>("loading");

  useEffect(() => {
    let cancelled = false;
    apiGet<ApiHistoryItem[]>("/api/me/history").then((data) => {
      if (cancelled) return;
      if (data) {
        setHistory(data.map(toHistoryItem));
        setLoad("ready");
      } else {
        setHistory(mockHistory);
        setLoad("sample");
      }
    });
    return () => {
      cancelled = true;
    };
  }, []);

  // Newest first. ISO dates sort correctly as strings.
  const items = [...history].sort((a, b) => b.date.localeCompare(a.date));
  const servedCount = items.filter((item) => item.outcome === "served").length;

  return (
    <AppShell>
      <main className={styles["history"]}>
        <header className={styles["history__header"]}>
          <h1 className={styles["history__title"]}>History</h1>
          <p className={styles["history__summary"]}>
            {load === "loading"
              ? "Loading visits"
              : items.length === 0
                ? "No past visits"
                : `${items.length} ${items.length === 1 ? "visit" : "visits"}, ${servedCount} served`}
          </p>
        </header>

        <div
          className={styles["history__list-region"]}
          aria-busy={load === "loading"}
        >
          {load === "loading" ? (
            <Skeleton
              rows={6}
              label="Loading your history"
              block={styles["history__skeleton"]}
            />
          ) : items.length === 0 ? (
            <section className={styles["history__empty"]}>
              <h2 className={styles["history__empty-title"]}>No history yet</h2>
              <p className={styles["history__empty-text"]}>
                Once you&apos;ve joined a queue, your past visits will show up here.
              </p>
              <Link href="/user-dashboard" className={styles["history__empty-link"]}>
                Go to dashboard
              </Link>
            </section>
          ) : (
            <ul
              className={styles["history__timeline"]}
              aria-label="Past queue visits, newest first"
            >
              {items.map((item) => (
                <li
                  key={item.id}
                  className={`${styles["history__item"]} ${OUTCOME_CLASS[item.outcome]}`}
                >
                  <div className={styles["history__item-body"]}>
                    <p className={styles["history__service"]}>{item.serviceName}</p>
                    <time className={styles["history__date"]} dateTime={item.date}>
                      {formatDate(item.date)}
                    </time>
                  </div>

                  <span className={styles["history__badge"]}>
                    <span className={styles["history__dot"]} aria-hidden="true" />
                    {OUTCOME_LABELS[item.outcome]}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>

        {load === "sample" && (
          <p className={styles["history__notice"]} role="status">
            Showing sample data because your history could not load.
          </p>
        )}
      </main>
    </AppShell>
  );
}
