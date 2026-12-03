"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useNotifications } from "@/app/ui/NotificationProvider";
import type { AppNotification } from "@/app/lib/types";
import styles from "@/app/ui/notifications/notifications.module.css";

type Filter = "all" | "unread";

const TYPE_LABELS: Record<AppNotification["type"], string> = {
  queue_update: "Queue update",
  status_change: "Status change",
};

function formatTime(timestamp: string): string {
  return new Date(timestamp).toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

function TypeIcon({ type }: { type: AppNotification["type"] }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {type === "status_change" ? (
        <>
          <circle cx="12" cy="12" r="10" />
          <path d="m9 12 2 2 4-4" />
        </>
      ) : (
        <>
          <path d="M8 6h13M8 12h13M8 18h13" />
          <path d="M3 6h.01M3 12h.01M3 18h.01" />
        </>
      )}
    </svg>
  );
}

export default function NotificationsPage() {
  const {
    notifications,
    unreadCount,
    markAsRead,
    markAllAsRead,
    status,
    errorMessage,
    refresh,
    pendingMutation,
    mutationError,
    retryMutation,
    dismissMutationError,
  } = useNotifications();
  const [filter, setFilter] = useState<Filter>("all");
  const mutationPending = pendingMutation !== null;
  const markingAllRead = pendingMutation?.kind === "all";

  const sorted = useMemo(
    () =>
      [...notifications].sort(
        (a, b) =>
          new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
      ),
    [notifications]
  );

  const visible =
    filter === "unread" ? sorted.filter((n) => !n.read) : sorted;

  const summary =
    status === "loading"
      ? "Loading notifications..."
      : status === "signed-out"
        ? "Sign in to see your notifications"
        : status === "error"
          ? "Notifications unavailable"
          : unreadCount > 0
            ? `${unreadCount} unread`
            : "You're all caught up";

  return (
    <main
      className={`page ${styles.notifications}`}
      aria-busy={status === "loading" || mutationPending}
    >
      <header className={`page__header ${styles["notifications__header"]}`}>
        <div>
          <h1
            className={`page__title ${styles["notifications__title"]} ${styles["notifications__title--context-xxl"]}`}
          >
            Notifications
          </h1>
          <p
            className={`page__subtitle ${styles["notifications__summary"]} ${styles["notifications__summary--context-sm"]}`}
            aria-live="polite"
          >
            {summary}
          </p>
        </div>
        <div className={styles["notifications__actions"]}>
          <button
            type="button"
            className={`button button--secondary ${styles["notifications__refresh"]}`}
            onClick={refresh}
            disabled={
              status === "loading" || status === "signed-out" || mutationPending
            }
          >
            Refresh
          </button>
          <button
            type="button"
            className={`button button--secondary ${styles["notifications__mark-all"]}`}
            onClick={markAllAsRead}
            disabled={status !== "ready" || unreadCount === 0 || mutationPending}
          >
            {markingAllRead ? "Marking..." : "Mark all as read"}
          </button>
        </div>
      </header>

      {status === "error" && (
        <div className={styles["notifications__error-banner"]} role="alert">
          <p
            className={`${styles["notifications__error-text"]} ${styles["notifications__error-text--context-sm"]}`}
          >
            {errorMessage ?? "Notifications could not be loaded."}
          </p>
          <button
            type="button"
            className="button button--secondary"
            onClick={refresh}
          >
            Try again
          </button>
        </div>
      )}

      {mutationError && (
        <div className={styles["notifications__error-banner"]} role="alert">
          <p
            className={`${styles["notifications__error-text"]} ${styles["notifications__error-text--context-sm"]}`}
          >
            {mutationError}
          </p>
          <div className={styles["notifications__error-actions"]}>
            <button
              type="button"
              className="button button--secondary"
              onClick={retryMutation}
              disabled={mutationPending}
            >
              {mutationPending ? "Retrying..." : "Try again"}
            </button>
            <button
              type="button"
              className="button button--secondary"
              onClick={dismissMutationError}
              disabled={mutationPending}
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      {status === "ready" && (
        <div
          className={styles["notifications__filters"]}
          role="group"
          aria-label="Filter notifications"
        >
          <button
            type="button"
            className={`${styles["notifications__filter"]} ${styles["notifications__filter--context-sm"]}`}
            aria-pressed={filter === "all"}
            onClick={() => setFilter("all")}
          >
            All
            <span
              className={`${styles["notifications__count"]} ${styles["notifications__count--context-xxs"]}`}
            >
              {notifications.length}
            </span>
          </button>
          <button
            type="button"
            className={`${styles["notifications__filter"]} ${styles["notifications__filter--context-sm"]}`}
            aria-pressed={filter === "unread"}
            onClick={() => setFilter("unread")}
          >
            Unread
            <span
              className={`${styles["notifications__count"]} ${styles["notifications__count--context-xxs"]}`}
            >
              {unreadCount}
            </span>
          </button>
        </div>
      )}

      {status === "loading" ? (
        <div className={`card ${styles["notifications__card"]}`}>
          <div
            className={styles["notifications__skeleton"]}
            role="status"
            aria-live="polite"
          >
            <span
              className={`${styles["notifications__skeleton-line"]} ${styles["notifications__skeleton-line--short"]}`}
              aria-hidden="true"
            />
            <span
              className={styles["notifications__skeleton-line"]}
              aria-hidden="true"
            />
            <span
              className={`${styles["notifications__skeleton-line"]} ${styles["notifications__skeleton-line--wide"]}`}
              aria-hidden="true"
            />
            <span className={styles["notifications__sr-only"]}>
              Loading your notifications...
            </span>
          </div>
        </div>
      ) : status === "signed-out" ? (
        <section className={`empty-state ${styles["notifications__empty"]}`}>
          <h2
            className={`${styles["notifications__empty-title"]} ${styles["notifications__empty-title--context-md"]}`}
          >
            You&apos;re signed out
          </h2>
          <p
            className={`${styles["notifications__empty-text"]} ${styles["notifications__empty-text--context-sm"]}`}
          >
            Sign in to see updates about your place in line.
          </p>
          <Link
            href="/registration"
            className={`button button--primary ${styles["notifications__empty-link"]}`}
          >
            Sign in
          </Link>
        </section>
      ) : status === "error" ? (
        <section className={`empty-state ${styles["notifications__empty"]}`}>
          <h2
            className={`${styles["notifications__empty-title"]} ${styles["notifications__empty-title--context-md"]}`}
          >
            Couldn&apos;t load notifications
          </h2>
          <p
            className={`${styles["notifications__empty-text"]} ${styles["notifications__empty-text--context-sm"]}`}
          >
            Your updates reappear once the connection is back.
          </p>
        </section>
      ) : visible.length === 0 ? (
        <section className={`empty-state ${styles["notifications__empty"]}`}>
          <h2
            className={`${styles["notifications__empty-title"]} ${styles["notifications__empty-title--context-md"]}`}
          >
            {filter === "unread" ? "Nothing unread" : "No notifications yet"}
          </h2>
          <p
            className={`${styles["notifications__empty-text"]} ${styles["notifications__empty-text--context-sm"]}`}
          >
            {filter === "unread"
              ? "Every update has been read. Switch to All to see past updates."
              : "Join a queue and updates about your place in line will show up here."}
          </p>
        </section>
      ) : (
        <ul className={`card ${styles["notifications__list"]}`}>
          {visible.map((n) => {
            const saving =
              pendingMutation?.kind === "one" && pendingMutation.id === n.id;

            return (
            <li
              key={n.id}
              className={`${styles["notifications__item"]} ${
                n.read
                  ? styles["notifications__item--read"]
                  : styles["notifications__item--unread"]
              }`}
            >
              <span className={styles["notifications__icon"]}>
                <TypeIcon type={n.type} />
              </span>
              <div className={styles["notifications__body"]}>
                <p
                  className={`${styles["notifications__message"]} ${styles["notifications__message--context-sm"]}`}
                  title={n.message}
                >
                  {!n.read && (
                    <span className={styles["notifications__sr-only"]}>
                      Unread:{" "}
                    </span>
                  )}
                  {n.message}
                </p>
                <p
                  className={`${styles["notifications__meta"]} ${styles["notifications__meta--context-xs"]}`}
                >
                  {TYPE_LABELS[n.type]}
                  <span
                    className={styles["notifications__sep"]}
                    aria-hidden="true"
                  >
                    /
                  </span>
                  <time dateTime={n.timestamp}>
                    {formatTime(n.timestamp)}
                  </time>
                </p>
              </div>
              {(!n.read || saving) && (
                <button
                  type="button"
                  className={`button button--secondary ${styles["notifications__mark-one"]} ${styles["notifications__mark-one--context-xs"]}`}
                  onClick={() => markAsRead(n.id)}
                  disabled={mutationPending}
                >
                  {saving ? "Saving..." : "Mark as read"}
                </button>
              )}
            </li>
            );
          })}
        </ul>
      )}
    </main>
  );
}
