"use client";

import { useMemo, useState } from "react";
import { useNotifications } from "@/app/lib/NotificationContext";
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
  const { notifications, unreadCount, markAsRead, markAllAsRead } =
    useNotifications();
  const [filter, setFilter] = useState<Filter>("all");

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

  return (
    <main className={`page ${styles.notifications}`}>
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
            {unreadCount > 0
              ? `${unreadCount} unread`
              : "You're all caught up"}
          </p>
        </div>
        <button
          type="button"
          className={`button button--secondary ${styles["notifications__mark-all"]}`}
          onClick={markAllAsRead}
          disabled={unreadCount === 0}
        >
          Mark all as read
        </button>
      </header>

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

      {visible.length === 0 ? (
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
          {visible.map((n) => (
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
              {!n.read && (
                <button
                  type="button"
                  className={`button button--secondary ${styles["notifications__mark-one"]} ${styles["notifications__mark-one--context-xs"]}`}
                  onClick={() => markAsRead(n.id)}
                >
                  Mark as read
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}
