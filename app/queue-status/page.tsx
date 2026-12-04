"use client";

import AppShell from "../ui/AppShell";
import styles from "../ui/queue-status/queue-status.module.css";
import { useQueue } from "../lib/QueueContext";

const PROGRESS = { waiting: 2, almost_ready: 4, served: 5 } as const;
const TOTAL_STEPS = 5;

export default function QueueStatusPage() {
  const {
    queueEntry,
    serviceName,
    error,
    loading,
    leaveQueue,
    refreshQueue,
  } = useQueue();

  if (loading) {
    return (
      <AppShell>
        <main className={styles["queue-status"]}>
          <h1 className={styles["queue-status__title"]}>Queue status</h1>
          <div className={styles["queue-status__card"]}>
            <p className={styles["queue-status__muted"]}>Loading your queue information...</p>
          </div>
        </main>
      </AppShell>
    );
  }

  if (!queueEntry) {
    return (
      <AppShell>
        <main className={styles["queue-status"]}>
          <h1 className={styles["queue-status__title"]}>Queue status</h1>

          <div className={styles["queue-status__card"]}>
            <h2 className={styles["queue-status__empty-title"]}>You are not in a queue.</h2>
            <p className={styles["queue-status__empty-text"]}>
              Join a service to see your spot and wait time here.
            </p>

            {error && (
              <p className={styles["queue-status__alert"]} role="alert">
                {error}
              </p>
            )}

            <button
              className={styles["queue-status__refresh"]}
              onClick={refreshQueue}
              disabled={loading}
            >
              Refresh queue status
            </button>
          </div>
        </main>
      </AppShell>
    );
  }

  const statusLabel =
    queueEntry.status === "waiting"
      ? "In line"
      : queueEntry.status === "almost_ready"
        ? "Almost ready"
        : "Served";

  const hint =
    queueEntry.status === "waiting"
      ? "You are currently waiting in line."
      : queueEntry.status === "almost_ready"
        ? "You are almost next! Please be ready."
        : "You have been served. Thank you!";

  const done = PROGRESS[queueEntry.status];

  return (
    <AppShell>
      <main className={styles["queue-status"]}>
        <h1 className={styles["queue-status__title"]}>Queue status</h1>

        <div
          className={`${styles["queue-status__card"]} ${
            queueEntry.status === "almost_ready" ? styles["queue-status__card--almost"] : ""
          } ${queueEntry.status === "served" ? styles["queue-status__card--served"] : ""}`}
        >
          <div className={styles["queue-status__top"]}>
            <div>
              <p className={styles["queue-status__eyebrow"]}>Your queue</p>
              <h2 className={styles["queue-status__service-name"]}>
                {serviceName ?? "Your Service Queue"}
              </h2>
            </div>

            <span className={styles["queue-status__status"]}>
              <span className={styles["queue-status__status-dot"]} aria-hidden="true" />
              {statusLabel}
            </span>
          </div>

          <dl className={styles["queue-status__facts"]}>
            <div>
              <dt className={styles["queue-status__fact-label"]}>Position</dt>
              <dd className={styles["queue-status__fact-value"]} aria-live="polite">
                {queueEntry.position}
              </dd>
            </div>
            <div>
              <dt className={styles["queue-status__fact-label"]}>Estimated wait</dt>
              <dd className={styles["queue-status__fact-wait"]}>
                {queueEntry.estimatedWaitMinutes} min
              </dd>
            </div>
          </dl>

          <div
            className={styles["queue-status__progress"]}
            role="img"
            aria-label={`${done} of ${TOTAL_STEPS} steps to service`}
          >
            {Array.from({ length: TOTAL_STEPS }, (_, index) => (
              <span
                key={index}
                className={index < done ? styles["queue-status__progress-done"] : undefined}
              />
            ))}
          </div>

          <p className={styles["queue-status__hint"]}>{hint}</p>

          {error && (
            <p className={styles["queue-status__alert"]} role="alert">
              {error}
            </p>
          )}

          <div className={styles["queue-status__actions"]}>
            <button
              className={styles["queue-status__refresh"]}
              onClick={refreshQueue}
              disabled={loading}
            >
              {loading ? "Refreshing..." : "Refresh queue status"}
            </button>

            {queueEntry.status !== "served" && (
              <button className={styles["queue-status__leave"]} onClick={leaveQueue}>
                Leave queue
              </button>
            )}
          </div>
        </div>
      </main>
    </AppShell>
  );
}