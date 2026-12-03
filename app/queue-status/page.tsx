"use client";

import styles from "../ui/queue-status/queue-status.module.css";
import { useQueue } from "../lib/QueueContext";
import { useLiveRefresh } from "../ui/useLiveRefresh";

export default function QueueStatusPage() {
  const {
    queueEntry,
    serviceName,
    error,
    loading,
    leaveQueue,
    refreshQueue,
  } = useQueue();

  // Keep the position fresh while the page is open and on tab return.
  useLiveRefresh(refreshQueue);

  const statusClass =
    queueEntry?.status === "served"
      ? "badge--success"
      : queueEntry?.status === "almost_ready"
        ? "badge--warning"
        : "badge--neutral";

  // Only show the skeleton for the first load; background polls keep the card.
  if (loading && !queueEntry) {
    return (
      <main className={`page ${styles["queue-status"]}`}>
        <header className="page__header">
          <h1 className={`page__title ${styles["queue-status__title"]} ${styles["queue-status__title--context-xl"]}`}>
            Queue Status
          </h1>
        </header>
        <section className="card">
          <p className={`${styles["queue-status__text"]} ${styles["queue-status__text--context-sm"]}`}>
            Loading your queue information...
          </p>
        </section>
      </main>
    );
  }

  if (!queueEntry) {
    return (
      <main className={`page ${styles["queue-status"]}`}>
        <header className="page__header">
          <h1 className={`page__title ${styles["queue-status__title"]} ${styles["queue-status__title--context-xl"]}`}>
            Queue Status
          </h1>
        </header>

        <section className="card">
          <p className={`${styles["queue-status__text"]} ${styles["queue-status__text--context-sm"]}`}>
            You are not currently in a queue.
          </p>

          {error && (
            <p className={styles["queue-status__alert"]} role="alert">
              {error}
            </p>
          )}

          <div className={styles["queue-status__actions"]}>
            <button
              className="button button--primary"
              onClick={refreshQueue}
              disabled={loading}
            >
              Refresh Queue Status
            </button>
          </div>
        </section>
      </main>
    );
  }

  return (
    <main className={`page ${styles["queue-status"]}`}>
      <header className="page__header">
        <h1 className={`page__title ${styles["queue-status__title"]} ${styles["queue-status__title--context-xl"]}`}>
          Queue Status
        </h1>
      </header>

      <section className="card">
        <h2 className={`${styles["queue-status__service"]} ${styles["queue-status__service--context-lg"]}`}>
          {serviceName ?? "Your Service Queue"}
        </h2>

        <dl className={styles["queue-status__stats"]}>
          <div className={styles["queue-status__stat"]}>
            <dt className={styles["queue-status__stat-label"]}>Current position</dt>
            <dd className={styles["queue-status__stat-value"]}>
              {queueEntry.position}
            </dd>
          </div>

          <div className={styles["queue-status__stat"]}>
            <dt className={styles["queue-status__stat-label"]}>Estimated wait</dt>
            <dd className={styles["queue-status__stat-value"]}>
              {queueEntry.estimatedWaitMinutes} minutes
            </dd>
          </div>
        </dl>

        <div className={styles["queue-status__status-row"]}>
          <span className={styles["queue-status__status-label"]}>Status</span>
          <span className={`badge ${statusClass}`}>
            {queueEntry.status.replace("_", " ")}
          </span>
        </div>

        {queueEntry.status === "waiting" && (
          <p className={`${styles["queue-status__text"]} ${styles["queue-status__text--context-sm"]}`}>
            You are currently waiting in line.
          </p>
        )}

        {queueEntry.status === "almost_ready" && (
          <p className={`${styles["queue-status__text"]} ${styles["queue-status__text--context-sm"]}`}>
            You are almost next! Please be ready.
          </p>
        )}

        {queueEntry.status === "served" && (
          <p className={`${styles["queue-status__text"]} ${styles["queue-status__text--context-sm"]}`}>
            You have been served. Thank you!
          </p>
        )}

        {error && (
          <p className={styles["queue-status__alert"]} role="alert">
            {error}
          </p>
        )}

        {loading && (
          <p
            className={`${styles["queue-status__text"]} ${styles["queue-status__text--context-sm"]}`}
            role="status"
          >
            Refreshing queue status...
          </p>
        )}

        <div className={styles["queue-status__actions"]}>
          <button
            className="button button--primary"
            onClick={refreshQueue}
            disabled={loading}
          >
            {loading ? "Refreshing..." : "Refresh Queue Status"}
          </button>

          {queueEntry.status !== "served" && (
            <button className="button button--secondary" onClick={leaveQueue}>
              Leave Queue
            </button>
          )}
        </div>
      </section>
    </main>
  );
}
