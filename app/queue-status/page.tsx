
"use client";

import styles from "../ui/queue-status/queue-status.module.css";
import { useQueue } from "../lib/QueueContext";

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
      <main className={styles.container}>
        <h1>Queue Status</h1>
        <div className={styles.card}>
          <p>Loading your queue information...</p>
        </div>
      </main>
    );
  }

  if (!queueEntry) {
    return (
      <main className={styles.container}>
        <h1>Queue Status</h1>

        <div className={styles.card}>
          <p>You are not currently in a queue.</p>

          {error && <p role="alert">{error}</p>}

          <button onClick={refreshQueue} disabled={loading}>
            Refresh Queue Status
          </button>
        </div>
      </main>
    );
  }

  return (
    <main className={styles.container}>
      <h1>Queue Status</h1>

      <div className={styles.card}>
        <h2>{serviceName ?? "Your Service Queue"}</h2>

        <p>
          Current position: {queueEntry.position}
        </p>

        <p>
          Estimated wait: {queueEntry.estimatedWaitMinutes} minutes
        </p>

        <p>
          Status: {queueEntry.status.replace("_", " ")}
        </p>

        {queueEntry.status === "waiting" && (
          <p>You are currently waiting in line.</p>
        )}

        {queueEntry.status === "almost_ready" && (
          <p>You are almost next! Please be ready.</p>
        )}

        {queueEntry.status === "served" && (
          <p>You have been served. Thank you!</p>
        )}

        {error && (
          <p role="alert">{error}</p>
        )}

        <button onClick={refreshQueue} disabled={loading}>
          {loading ? "Refreshing..." : "Refresh Queue Status"}
        </button>

        {queueEntry.status !== "served" && (
          <button onClick={leaveQueue}>
            Leave Queue
          </button>
        )}
      </div>
    </main>
  );
}
