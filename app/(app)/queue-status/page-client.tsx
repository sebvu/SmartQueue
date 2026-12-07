"use client";

import styles from "@/app/ui/queue-status/queue-status.module.css";
import { useQueue } from "@/app/lib/QueueContext";

const STATUS = {
  pending: {
    label: "Waiting for approval",
    hint: "Staff need to approve your request. You will get a place in line once they do.",
    progress: 1,
  },
  waiting: {
    label: "In line",
    hint: "You are currently waiting in line.",
    progress: 2,
  },
  almost_ready: {
    label: "Almost ready",
    hint: "You are almost next! Please be ready.",
    progress: 4,
  },
  serving: {
    label: "Being served",
    hint: "It’s your turn! Please head to the service area.",
    progress: 5,
  },
  served: {
    label: "Served",
    hint: "You have been served. Thank you!",
    progress: 5,
  },
} as const;
const TOTAL_STEPS = 5;

export default function QueueStatusPage() {
  const {
    queueEntry,
    serviceName,
    error,
    leaveQueue,
    refreshQueue,
  } = useQueue();

  if (!queueEntry) {
    return (
      <div className={styles["queue-status"]}>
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
          >
            Refresh queue status
          </button>
        </div>
      </div>
    );
  }

  const { label, hint, progress } = STATUS[queueEntry.status];
  const reachedService = queueEntry.status === "serving" || queueEntry.status === "served";

  return (
    <div className={styles["queue-status"]}>
      <h1 className={styles["queue-status__title"]}>Queue status</h1>

      <div
        className={`${styles["queue-status__card"]} ${
          queueEntry.status === "almost_ready" ? styles["queue-status__card--almost"] : ""
        } ${reachedService ? styles["queue-status__card--served"] : ""}`}
      >
        <div className={styles["queue-status__top"]}>
          <div>
            <p className={styles["queue-status__eyebrow"]}>Your queue</p>
            <h2 className={styles["queue-status__service-name"]}>
              {serviceName ?? "Your Service Queue"}
            </h2>
          </div>

          <span className={styles["queue-status__status"]} aria-live="polite">
            <span className={styles["queue-status__status-dot"]} aria-hidden="true" />
            {label}
          </span>
        </div>

        {queueEntry.status !== "pending" && queueEntry.status !== "serving" && (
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
        )}

        <div
          className={styles["queue-status__progress"]}
          role="img"
          aria-label={`${progress} of ${TOTAL_STEPS} steps to service`}
        >
          {Array.from({ length: TOTAL_STEPS }, (_, index) => (
            <span
              key={index}
              className={index < progress ? styles["queue-status__progress-done"] : undefined}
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
          >
            Refresh queue status
          </button>

          {!reachedService && (
            <button className={styles["queue-status__leave"]} onClick={leaveQueue}>
              Leave queue
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
