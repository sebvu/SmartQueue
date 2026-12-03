"use client";

import Link from "next/link";
import { useState } from "react";
import styles from "../ui/queue-status/queue-status.module.css";
import { useQueueState } from "../ui/useQueueState";
import { useSession } from "../ui/SessionProvider";
import { useLiveRefresh } from "../ui/useLiveRefresh";
import { formatTime } from "../lib/format";

export default function QueueStatusPage() {
  const {
    state,
    error,
    refreshing,
    leaveQueue,
    refreshQueue,
    dismissServed,
  } = useQueueState();
  const { refresh: refreshSession } = useSession();
  const [retrying, setRetrying] = useState(false);

  async function retrySession() {
    // A direct API failure can sign the user out without the guard running.
    // Re-check the session, then fetch the entry again.
    setRetrying(true);

    try {
      await refreshSession();
      await refreshQueue();
    } finally {
      setRetrying(false);
    }
  }

  // Keep the position fresh while the page is open and on tab return.
  useLiveRefresh(refreshQueue);

  const statusClass =
    state.status === "in-queue" && state.entry.status === "served"
      ? "badge--success"
      : state.status === "in-queue" && state.entry.status === "almost_ready"
        ? "badge--warning"
        : "badge--neutral";

  // Only show the skeleton for the first load; background polls keep the card.
  if (state.status === "loading") {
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

  if (state.status === "signed-out") {
    return (
      <main className={`page ${styles["queue-status"]}`}>
        <header className="page__header">
          <h1 className={`page__title ${styles["queue-status__title"]} ${styles["queue-status__title--context-xl"]}`}>
            Queue Status
          </h1>
        </header>

        <section className="card">
          <p className={`${styles["queue-status__text"]} ${styles["queue-status__text--context-sm"]}`}>
            You are signed out, so there is no queue to show.
          </p>

          <p className={`${styles["queue-status__text"]} ${styles["queue-status__text--context-sm"]}`}>
            {error
              ? "Your session could not be confirmed."
              : "Sign in to see your position and updates."}
          </p>

          {error && (
            <p className={styles["queue-status__alert"]} role="alert">
              {error}
            </p>
          )}

          <div className={styles["queue-status__actions"]}>
            <Link className="button button--primary" href="/registration">
              Sign in
            </Link>
            <button
              type="button"
              className="button button--secondary"
              onClick={() => void retrySession()}
              disabled={retrying}
            >
              {retrying ? "Checking..." : "Try again"}
            </button>
          </div>
        </section>
      </main>
    );
  }

  if (state.status === "error") {
    return (
      <main className={`page ${styles["queue-status"]}`}>
        <header className="page__header">
          <h1 className={`page__title ${styles["queue-status__title"]} ${styles["queue-status__title--context-xl"]}`}>
            Queue Status
          </h1>
        </header>

        <section className="card">
          <p className={`${styles["queue-status__text"]} ${styles["queue-status__text--context-sm"]}`}>
            Your queue status could not be loaded.
          </p>

          <p className={styles["queue-status__alert"]} role="alert">
            {state.message}
          </p>

          <div className={styles["queue-status__actions"]}>
            <button
              className="button button--primary"
              onClick={refreshQueue}
              disabled={refreshing}
            >
              Try again
            </button>
          </div>
        </section>
      </main>
    );
  }

  if (state.status === "served") {
    return (
      <main className={`page ${styles["queue-status"]}`}>
        <header className="page__header">
          <h1 className={`page__title ${styles["queue-status__title"]} ${styles["queue-status__title--context-xl"]}`}>
            Queue Status
          </h1>
        </header>

        <section
          className={`card ${styles["queue-status__card--served"]}`}
          role="status"
        >
          <span className="badge badge--success">Served</span>

          <h2 className={`${styles["queue-status__service"]} ${styles["queue-status__service--context-lg"]}`}>
            {state.serviceName ?? "Your queue"}
          </h2>

          <p className={`${styles["queue-status__text"]} ${styles["queue-status__text--context-sm"]}`}>
            You&apos;ve been served at {formatTime(state.servedAt)}. Thanks for
            waiting — this visit is now in your history.
          </p>

          <div className={styles["queue-status__actions"]}>
            <Link className="button button--primary" href="/join-queue">
              Join another queue
            </Link>
            <Link className="button button--secondary" href="/history">
              View history
            </Link>
            <button
              type="button"
              className="button button--secondary"
              onClick={dismissServed}
            >
              Done
            </button>
          </div>
        </section>
      </main>
    );
  }

  if (state.status === "not-in-queue") {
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

          <div className={styles["queue-status__actions"]}>
            <button
              className="button button--primary"
              onClick={refreshQueue}
              disabled={refreshing}
            >
              Refresh Queue Status
            </button>
            <Link className="button button--secondary" href="/join-queue">
              Join a queue
            </Link>
          </div>
        </section>
      </main>
    );
  }

  const { entry, serviceName } = state;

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
            <dd className={styles["queue-status__stat-value"]}>{entry.position}</dd>
          </div>

          <div className={styles["queue-status__stat"]}>
            <dt className={styles["queue-status__stat-label"]}>Estimated wait</dt>
            <dd className={styles["queue-status__stat-value"]}>
              {entry.estimatedWaitMinutes} minutes
            </dd>
          </div>
        </dl>

        <div className={styles["queue-status__status-row"]}>
          <span className={styles["queue-status__status-label"]}>Status</span>
          <span className={`badge ${statusClass}`}>
            {entry.status.replace("_", " ")}
          </span>
        </div>

        {entry.status === "waiting" && (
          <p className={`${styles["queue-status__text"]} ${styles["queue-status__text--context-sm"]}`}>
            You are currently waiting in line.
          </p>
        )}

        {entry.status === "almost_ready" && (
          <p className={`${styles["queue-status__text"]} ${styles["queue-status__text--context-sm"]}`}>
            You are almost next! Please be ready.
          </p>
        )}

        {entry.status === "served" && (
          <p className={`${styles["queue-status__text"]} ${styles["queue-status__text--context-sm"]}`}>
            You have been served. Thank you!
          </p>
        )}

        {error && (
          <p className={styles["queue-status__alert"]} role="alert">
            {error}
          </p>
        )}

        {refreshing && (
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
            disabled={refreshing}
          >
            {refreshing ? "Refreshing..." : "Refresh Queue Status"}
          </button>

          {entry.status !== "served" && (
            <button className="button button--secondary" onClick={leaveQueue}>
              Leave Queue
            </button>
          )}
        </div>
      </section>
    </main>
  );
}
