"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { useNotifications } from "@/app/lib/NotificationContext";
import { mockQueueEntry, mockServices } from "@/app/lib/mockData";
import { apiGet } from "@/app/lib/api";
import { toCurrentEntry, type ApiMyEntry } from "@/app/lib/apiMappers";
import { TYPE_LABELS, formatTime, formatWait } from "@/app/lib/format";
import type { QueueEntry, QueueStatus } from "@/app/lib/types";
import styles from "@/app/ui/user-dashboard/user-dashboard.module.css";

// Routes owned by the Join Queue / Queue Status screens. Change here if they differ.
const JOIN_QUEUE_PATH = "/join-queue";
const QUEUE_STATUS_PATH = "/queue-status";

const LATEST_NOTIFICATION_COUNT = 3;

const STATUS_COPY: Record<QueueStatus, { label: string; hint: string }> = {
  waiting: {
    label: "Waiting",
    hint: "You're in line. We'll let you know when you're close.",
  },
  almost_ready: {
    label: "Almost ready",
    hint: "You're almost up. Head to the service area.",
  },
  served: {
    label: "Served",
    hint: "You've been served. Thanks for waiting.",
  },
};

const STATUS_BADGE: Record<QueueStatus, string> = {
  waiting: "badge--neutral",
  almost_ready: "badge--warning",
  served: "badge--success",
};

const STATUS_DOT: Record<QueueStatus, string> = {
  waiting: styles["user-dashboard__dot--waiting"],
  almost_ready: styles["user-dashboard__dot--almost-ready"],
  served: styles["user-dashboard__dot--served"],
};

// The signed-in user's current queue, from the API. Falls back to the sample entry
// if the request fails (for example, not logged in yet).
type Current = { entry: QueueEntry | null; serviceName: string | null };

function useCurrentEntry(): Current {
  const [current, setCurrent] = useState<Current>({
    entry: mockQueueEntry,
    serviceName: null,
  });

  useEffect(() => {
    let cancelled = false;
    apiGet<ApiMyEntry[]>("/api/me/entries").then((data) => {
      if (cancelled || !data) return;
      setCurrent(data.length > 0 ? toCurrentEntry(data[0]) : { entry: null, serviceName: null });
    });
    return () => {
      cancelled = true;
    };
  }, []);

  return current;
}

export default function UserDashboardPage() {
  const { notifications, unreadCount } = useNotifications();
  const { entry, serviceName } = useCurrentEntry();

  const currentService = entry
    ? mockServices.find((s) => s.id === entry.serviceId)
    : undefined;

  const openServices = mockServices.filter((s) => s.isOpen);
  const closedCount = mockServices.length - openServices.length;

  const latest = useMemo(
    () =>
      [...notifications]
        .sort(
          (a, b) =>
            new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
        )
        .slice(0, LATEST_NOTIFICATION_COUNT),
    [notifications]
  );

  return (
    <>
      <main className={`page ${styles["user-dashboard"]}`}>
        <h1
          className={`page__title ${styles["user-dashboard__title"]} ${styles["user-dashboard__title--context-xxl"]}`}
        >
          Dashboard
        </h1>

        <section
          className={`card ${styles["user-dashboard__status-card"]}`}
          aria-labelledby="status-heading"
        >
          <h2
            id="status-heading"
            className={`${styles["user-dashboard__section-title"]} ${styles["user-dashboard__section-title--context-md"]}`}
          >
            Your queue
          </h2>

          {entry ? (
            <>
              <div className={styles["user-dashboard__status-top"]}>
                <p
                  className={`${styles["user-dashboard__service-name"]} ${styles["user-dashboard__service-name--context-lg"]}`}
                >
                  {serviceName ?? currentService?.name ?? "Your queue"}
                </p>
                <span
                  className={`badge ${styles["user-dashboard__badge"]} ${STATUS_BADGE[entry.status]}`}
                >
                  <span
                    className={`${styles["user-dashboard__dot"]} ${STATUS_DOT[entry.status]}`}
                    aria-hidden="true"
                  />
                  {STATUS_COPY[entry.status].label}
                </span>
              </div>

              {entry.status !== "served" && (
                <dl className={styles["user-dashboard__stats"]}>
                  <div className={styles["user-dashboard__stat"]}>
                    <dt
                      className={`${styles["user-dashboard__stat-label"]} ${styles["user-dashboard__stat-label--context-xs"]}`}
                    >
                      Position
                    </dt>
                    <dd
                      className={`${styles["user-dashboard__stat-value"]} ${styles["user-dashboard__stat-value--context-xl"]}`}
                    >
                      {entry.position}
                    </dd>
                  </div>
                  <div className={styles["user-dashboard__stat"]}>
                    <dt
                      className={`${styles["user-dashboard__stat-label"]} ${styles["user-dashboard__stat-label--context-xs"]}`}
                    >
                      Estimated wait
                    </dt>
                    <dd
                      className={`${styles["user-dashboard__stat-value"]} ${styles["user-dashboard__stat-value--context-xl"]}`}
                    >
                      {formatWait(entry.estimatedWaitMinutes)}
                    </dd>
                  </div>
                </dl>
              )}

              <p
                className={`${styles["user-dashboard__hint"]} ${styles["user-dashboard__hint--context-sm"]}`}
              >
                {STATUS_COPY[entry.status].hint}
              </p>
              <Link
                href={QUEUE_STATUS_PATH}
                className={`button button--primary ${styles["user-dashboard__status-link"]}`}
              >
                View queue status
              </Link>
            </>
          ) : (
            <div
              className={`empty-state ${styles["user-dashboard__empty-inline"]}`}
            >
              <p
                className={`${styles["user-dashboard__empty-title"]} ${styles["user-dashboard__empty-title--context-md"]}`}
              >
                You&apos;re not in a queue
              </p>
              <p
                className={`${styles["user-dashboard__empty-text"]} ${styles["user-dashboard__empty-text--context-sm"]}`}
              >
                Pick a service below to join the line and track your spot.
              </p>
            </div>
          )}
        </section>

        <div className={styles["user-dashboard__columns"]}>
          <section
            className={`card ${styles["user-dashboard__panel"]}`}
            aria-labelledby="services-heading"
          >
            <h2
              id="services-heading"
              className={`${styles["user-dashboard__section-title"]} ${styles["user-dashboard__section-title--context-md"]}`}
            >
              Open services
            </h2>

            {openServices.length === 0 ? (
              <p
                className={`${styles["user-dashboard__empty-text"]} ${styles["user-dashboard__empty-text--context-sm"]}`}
              >
                No services are open right now. Check back soon.
              </p>
            ) : (
              <ul className={styles["user-dashboard__list"]}>
                {openServices.map((service) => {
                  const isCurrent = entry?.serviceId === service.id;
                  return (
                    <li
                      key={service.id}
                      className={styles["user-dashboard__service-row"]}
                    >
                      <div className={styles["user-dashboard__service-info"]}>
                        <p
                          className={`${styles["user-dashboard__service-title"]} ${styles["user-dashboard__service-title--context-sm"]}`}
                        >
                          {service.name}
                        </p>
                        <p
                          className={`${styles["user-dashboard__meta"]} ${styles["user-dashboard__meta--context-xs"]}`}
                        >
                          About {formatWait(service.estimatedWaitMinutes)} wait
                          <span
                            className={styles["user-dashboard__sep"]}
                            aria-hidden="true"
                          >
                            /
                          </span>
                          {service.queueLength} in line
                        </p>
                      </div>
                      {isCurrent ? (
                        <span
                          className={`${styles["user-dashboard__joined"]} ${styles["user-dashboard__joined--context-xs"]}`}
                        >
                          You&apos;re in this queue
                        </span>
                      ) : (
                        <Link
                          href={`${JOIN_QUEUE_PATH}?service=${service.id}`}
                          className={`button button--secondary ${styles["user-dashboard__join-link"]} ${styles["user-dashboard__join-link--context-sm"]}`}
                          aria-label={`Join ${service.name}`}
                        >
                          Join
                        </Link>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}

            {closedCount > 0 && (
              <p
                className={`${styles["user-dashboard__note"]} ${styles["user-dashboard__note--context-xs"]}`}
              >
                {closedCount === 1
                  ? "1 service is closed right now."
                  : `${closedCount} services are closed right now.`}
              </p>
            )}
          </section>

          <section
            className={`card ${styles["user-dashboard__panel"]}`}
            aria-labelledby="notifications-heading"
          >
            <div className={styles["user-dashboard__panel-header"]}>
              <h2
                id="notifications-heading"
                className={`${styles["user-dashboard__section-title"]} ${styles["user-dashboard__section-title--context-md"]}`}
              >
                Notifications
              </h2>
              <p
                className={`${styles["user-dashboard__unread-count"]} ${styles["user-dashboard__unread-count--context-sm"]}`}
                aria-live="polite"
              >
                {unreadCount > 0 ? `${unreadCount} unread` : "All caught up"}
              </p>
            </div>

            {latest.length === 0 ? (
              <p
                className={`${styles["user-dashboard__empty-text"]} ${styles["user-dashboard__empty-text--context-sm"]}`}
              >
                Updates about your place in line will show up here.
              </p>
            ) : (
              <ul className={styles["user-dashboard__list"]}>
                {latest.map((n) => (
                  <li
                    key={n.id}
                    className={`${styles["user-dashboard__note-row"]} ${
                      n.read
                        ? styles["user-dashboard__note-row--read"]
                        : styles["user-dashboard__note-row--unread"]
                    }`}
                  >
                    <p
                      className={`${styles["user-dashboard__note-message"]} ${styles["user-dashboard__note-message--context-sm"]}`}
                    >
                      {!n.read && (
                        <span className={styles["user-dashboard__sr-only"]}>
                          Unread:{" "}
                        </span>
                      )}
                      {n.message}
                    </p>
                    <p
                      className={`${styles["user-dashboard__meta"]} ${styles["user-dashboard__meta--context-xs"]}`}
                    >
                      {TYPE_LABELS[n.type]}
                      <span
                        className={styles["user-dashboard__sep"]}
                        aria-hidden="true"
                      >
                        /
                      </span>
                      <time dateTime={n.timestamp}>
                        {formatTime(n.timestamp)}
                      </time>
                    </p>
                  </li>
                ))}
              </ul>
            )}

            <Link
              href="/notifications"
              className={`${styles["user-dashboard__view-all"]} ${styles["user-dashboard__view-all--context-sm"]}`}
            >
              View all notifications
            </Link>
          </section>
        </div>
      </main>
    </>
  );
}
