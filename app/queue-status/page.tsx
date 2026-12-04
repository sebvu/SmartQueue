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
        <main className={styles.container}>
          <h1 className={styles.title}>Queue status</h1>
          <div className={styles.card}>
            <p className={styles.muted}>Loading your queue information...</p>
          </div>
        </main>
      </AppShell>
    );
  }

  if (!queueEntry) {
    return (
      <AppShell>
        <main className={styles.container}>
          <h1 className={styles.title}>Queue status</h1>

          <div className={styles.card}>
            <h2 className={styles.emptyTitle}>You are not in a queue.</h2>
            <p className={styles.emptyText}>
              Join a service to see your spot and wait time here.
            </p>

            {error && (
              <p className={styles.alert} role="alert">
                {error}
              </p>
            )}

            <button
              className={styles.refresh}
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
      <main className={styles.container}>
        <h1 className={styles.title}>Queue status</h1>

        <div
          className={`${styles.card} ${
            queueEntry.status === "almost_ready" ? styles.cardAlmost : ""
          } ${queueEntry.status === "served" ? styles.cardServed : ""}`}
        >
          <div className={styles.top}>
            <div>
              <p className={styles.eyebrow}>Your queue</p>
              <h2 className={styles.serviceName}>
                {serviceName ?? "Your Service Queue"}
              </h2>
            </div>

            <span className={styles.status}>
              <span className={styles.statusDot} aria-hidden="true" />
              {statusLabel}
            </span>
          </div>

          <dl className={styles.facts}>
            <div>
              <dt className={styles.factLabel}>Position</dt>
              <dd className={styles.factValue} aria-live="polite">
                {queueEntry.position}
              </dd>
            </div>
            <div>
              <dt className={styles.factLabel}>Estimated wait</dt>
              <dd className={styles.factWait}>
                {queueEntry.estimatedWaitMinutes} min
              </dd>
            </div>
          </dl>

          <div
            className={styles.progress}
            role="img"
            aria-label={`${done} of ${TOTAL_STEPS} steps to service`}
          >
            {Array.from({ length: TOTAL_STEPS }, (_, index) => (
              <span
                key={index}
                className={index < done ? styles.progressDone : undefined}
              />
            ))}
          </div>

          <p className={styles.hint}>{hint}</p>

          {error && (
            <p className={styles.alert} role="alert">
              {error}
            </p>
          )}

          <div className={styles.actions}>
            <button
              className={styles.refresh}
              onClick={refreshQueue}
              disabled={loading}
            >
              {loading ? "Refreshing..." : "Refresh queue status"}
            </button>

            {queueEntry.status !== "served" && (
              <button className={styles.leave} onClick={leaveQueue}>
                Leave queue
              </button>
            )}
          </div>
        </div>
      </main>
    </AppShell>
  );
}