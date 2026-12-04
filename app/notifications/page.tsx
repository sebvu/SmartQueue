"use client";

import { useMemo, useState } from "react";
import { useNotifications } from "@/app/lib/NotificationContext";
import type { AppNotification } from "@/app/lib/types";
import AppShell from "@/app/ui/AppShell";
import Skeleton from "@/app/ui/Skeleton";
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
      width="20"
      height="20"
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
  const { notifications, status, unreadCount, markAsRead, markAllAsRead } =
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
    <AppShell>
      <main className={styles["notifications"]}>
      <header className={styles["notifications__header"]}>
        <div>
          <h1 className={styles["notifications__title"]}>Notifications</h1>
          <p className={styles["notifications__summary"]}>
            {status === "loading"
              ? "Loading"
              : unreadCount > 0
                ? `${unreadCount} unread`
                : "You're all caught up"}
          </p>
        </div>
        <button
          type="button"
          className={styles["notifications__mark-all"]}
          onClick={markAllAsRead}
          disabled={unreadCount === 0}
        >
          Mark all as read
        </button>
      </header>

      <div className={styles["notifications__filters"]} role="group" aria-label="Filter notifications">
        <button
          type="button"
          className={styles["notifications__filter"]}
          aria-pressed={filter === "all"}
          onClick={() => setFilter("all")}
        >
          All
          <span className={styles["notifications__count"]}>
            {status === "loading" ? "--" : notifications.length}
          </span>
        </button>
        <button
          type="button"
          className={styles["notifications__filter"]}
          aria-pressed={filter === "unread"}
          onClick={() => setFilter("unread")}
        >
          Unread
          <span className={styles["notifications__count"]}>
            {status === "loading" ? "--" : unreadCount}
          </span>
        </button>
      </div>

      <div
        className={styles["notifications__list-region"]}
        aria-busy={status === "loading"}
      >
        {status === "loading" ? (
          <Skeleton
            rows={6}
            label="Loading your notifications"
            block={styles["notifications__skeleton"]}
          />
        ) : visible.length === 0 ? (
          <section className={styles["notifications__empty"]}>
            <h2 className={styles["notifications__empty-title"]}>
              {filter === "unread" ? "Nothing unread" : "No notifications yet"}
            </h2>
            <p className={styles["notifications__empty-text"]}>
              {filter === "unread"
                ? "Every update has been read. Switch to All to see past updates."
                : "Join a queue and updates about your place in line will show up here."}
            </p>
          </section>
        ) : (
          <ul className={styles["notifications__list"]}>
            {visible.map((n) => (
              <li
                key={n.id}
                className={`${styles["notifications__item"]} ${n.read ? styles["notifications__item--read"] : styles["notifications__item--unread"]}`}
              >
                <span className={styles["notifications__icon"]}>
                  <TypeIcon type={n.type} />
                </span>
                <div className={styles["notifications__body"]}>
                  <p className={styles["notifications__message"]}>
                    {!n.read && <span className="sr-only">Unread: </span>}
                    {n.message}
                  </p>
                  <p className={styles["notifications__meta"]}>
                    {TYPE_LABELS[n.type]}
                    <span className={styles["notifications__sep"]} aria-hidden="true">
                      /
                    </span>
                    <time dateTime={n.timestamp}>{formatTime(n.timestamp)}</time>
                  </p>
                </div>
                {!n.read && (
                  <button
                    type="button"
                    className={styles["notifications__mark-one"]}
                    onClick={() => markAsRead(n.id)}
                  >
                    Mark as read
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>

      {status === "sample" && (
        <p className={styles["notifications__notice"]} role="status">
          Showing sample data because your notifications could not load.
        </p>
      )}
      </main>
    </AppShell>
  );
}
