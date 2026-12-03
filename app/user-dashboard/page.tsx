"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useNotifications } from "@/app/ui/NotificationProvider";
import { mockQueueEntry, mockServices } from "@/app/lib/mockData";
import { apiRequest } from "@/app/lib/api";
import { apiErrorMessage } from "@/app/ui/apiError";
import {
  toCurrentEntry,
  toService,
  type ApiMyEntry,
  type ApiQueueListItem,
} from "@/app/lib/apiMappers";
import { TYPE_LABELS, formatTime, formatWait } from "@/app/lib/format";
import type { QueueEntry, QueueStatus, Service } from "@/app/lib/types";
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

// The signed-in user's current queue and the open queue list, from the API.
// Sample data is only used as an explicit offline/demo fallback when a request fails.
type DashboardStatus = "loading" | "ready" | "signed-out" | "error";

type DashboardData = {
  entry: QueueEntry | null;
  // The queue summary embedded in the entry. It still names a deactivated queue
  // that `/api/queues` hides, so keep it as a fallback behind the queue list.
  entryQueueName: string | null;
  services: Service[];
  status: DashboardStatus;
  errorMessage: string | null;
  usingDemoData: boolean;
};

type DashboardState = DashboardData & { retry: () => void };

const INITIAL_DATA: DashboardData = {
  entry: null,
  entryQueueName: null,
  services: [],
  status: "loading",
  errorMessage: null,
  usingDemoData: false,
};

function useDashboardData(): DashboardState {
  const [data, setData] = useState<DashboardData>(INITIAL_DATA);
  const [reloadKey, setReloadKey] = useState(0);

  const retry = useCallback(() => {
    setReloadKey((key) => key + 1);
  }, []);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      setData((previous) => ({
        ...previous,
        status: "loading",
        errorMessage: null,
        usingDemoData: false,
      }));

      const [entriesResult, queuesResult] = await Promise.all([
        apiRequest<ApiMyEntry[]>("/api/me/entries", "GET"),
        apiRequest<ApiQueueListItem[]>("/api/queues", "GET"),
      ]);

      if (cancelled) return;

      // A 401 means the cookie expired; the interceptor will also redirect.
      // Keep this state separate so the dashboard never shows a false
      // "not in a queue" screen for a signed-out visitor.
      if (entriesResult.status === 401 || queuesResult.status === 401) {
        setData({
          entry: null,
          entryQueueName: null,
          services: [],
          status: "signed-out",
          errorMessage: null,
          usingDemoData: false,
        });
        return;
      }

      if (!entriesResult.ok || !queuesResult.ok) {
        setData({
          entry: mockQueueEntry,
          entryQueueName: null,
          services: mockServices,
          status: "error",
          errorMessage: apiErrorMessage(
            !entriesResult.ok ? entriesResult : queuesResult,
            "Could not load your dashboard. Please try again.",
          ),
          usingDemoData: true,
        });
        return;
      }

      const entries = entriesResult.data ?? [];
      const queues = queuesResult.data ?? [];
      const current = entries.length > 0 ? toCurrentEntry(entries[0]) : null;

      setData({
        entry: current?.entry ?? null,
        entryQueueName: entries[0]?.queue?.name ?? null,
        services: queues.map(toService),
        status: "ready",
        errorMessage: null,
        usingDemoData: false,
      });
    }

    void load();

    return () => {
      cancelled = true;
    };
  }, [reloadKey]);

  return { ...data, retry };
}

export default function UserDashboardPage() {
  const {
    notifications,
    unreadCount,
    status: notificationStatus,
  } = useNotifications();
  const {
    entry,
    entryQueueName,
    services,
    status,
    errorMessage,
    usingDemoData,
    retry,
  } = useDashboardData();

  const loading = status === "loading";

  const currentService = entry
    ? services.find((s) => s.id === entry.serviceId)
    : undefined;

  // Match against the freshly loaded queue list by server id first, then fall
  // back to the entry's own queue summary and finally to neutral copy.
  const currentServiceName = currentService?.name ?? entryQueueName;

  const openServices = services.filter((s) => s.isOpen);
  const closedCount = services.length - openServices.length;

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

        {status === "error" && (
          <div
            className={styles["user-dashboard__error-banner"]}
            role="alert"
          >
            <p
              className={`${styles["user-dashboard__error-text"]} ${styles["user-dashboard__error-text--context-sm"]}`}
            >
              {errorMessage ?? "Live data could not be loaded."}
              {usingDemoData
                ? " Showing sample data until the dashboard reconnects."
                : ""}
            </p>
            <button
              type="button"
              className="button button--secondary"
              onClick={retry}
            >
              Try again
            </button>
          </div>
        )}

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

          {status === "loading" ? (
            <div
              className={styles["user-dashboard__skeleton"]}
              role="status"
              aria-live="polite"
            >
              <span
                className={`${styles["user-dashboard__skeleton-line"]} ${styles["user-dashboard__skeleton-line--wide"]}`}
                aria-hidden="true"
              />
              <span
                className={styles["user-dashboard__skeleton-line"]}
                aria-hidden="true"
              />
              <span
                className={`${styles["user-dashboard__skeleton-line"]} ${styles["user-dashboard__skeleton-line--short"]}`}
                aria-hidden="true"
              />
              <span className={styles["user-dashboard__sr-only"]}>
                Loading your queue...
              </span>
            </div>
          ) : status === "signed-out" ? (
            <div
              className={`empty-state ${styles["user-dashboard__empty-inline"]}`}
            >
              <p
                className={`${styles["user-dashboard__empty-title"]} ${styles["user-dashboard__empty-title--context-md"]}`}
              >
                You&apos;re signed out
              </p>
              <p
                className={`${styles["user-dashboard__empty-text"]} ${styles["user-dashboard__empty-text--context-sm"]}`}
              >
                Sign in to see your queue, join a line, and track your spot.
              </p>
              <Link
                href="/registration"
                className={`button button--primary ${styles["user-dashboard__sign-in"]}`}
              >
                Sign in
              </Link>
            </div>
          ) : entry ? (
            <>
              <div className={styles["user-dashboard__status-top"]}>
                <p
                  className={`${styles["user-dashboard__service-name"]} ${styles["user-dashboard__service-name--context-lg"]}`}
                >
                  {currentServiceName ?? "Your queue"}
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

            {loading ? (
              <div
                className={styles["user-dashboard__skeleton"]}
                role="status"
                aria-live="polite"
              >
                <span
                  className={styles["user-dashboard__skeleton-line"]}
                  aria-hidden="true"
                />
                <span
                  className={`${styles["user-dashboard__skeleton-line"]} ${styles["user-dashboard__skeleton-line--short"]}`}
                  aria-hidden="true"
                />
                <span className={styles["user-dashboard__sr-only"]}>
                  Loading services...
                </span>
              </div>
            ) : status === "signed-out" ? (
              <p
                className={`${styles["user-dashboard__empty-text"]} ${styles["user-dashboard__empty-text--context-sm"]}`}
              >
                Sign in to see the services that are open right now.
              </p>
            ) : openServices.length === 0 ? (
              <p
                className={`${styles["user-dashboard__empty-text"]} ${styles["user-dashboard__empty-text--context-sm"]}`}
              >
                No services are open right now. Check back soon.
              </p>
            ) : (
              <>
                {entry && (
                  <p
                    className={`${styles["user-dashboard__note"]} ${styles["user-dashboard__note--context-xs"]}`}
                  >
                    You&apos;re already in a queue. Leave it from your{" "}
                    <Link
                      href={QUEUE_STATUS_PATH}
                      className={styles["user-dashboard__note-link"]}
                    >
                      queue status page
                    </Link>{" "}
                    before joining another.
                  </p>
                )}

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
              </>
            )}

            {!loading && closedCount > 0 && (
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
                {notificationStatus === "loading"
                  ? "Loading updates..."
                  : notificationStatus === "error"
                    ? "Updates unavailable"
                    : unreadCount > 0
                      ? `${unreadCount} unread`
                      : "All caught up"}
              </p>
            </div>

            {notificationStatus === "loading" ? (
              <p
                className={`${styles["user-dashboard__empty-text"]} ${styles["user-dashboard__empty-text--context-sm"]}`}
              >
                Loading your notifications...
              </p>
            ) : notificationStatus === "error" ? (
              <p
                className={`${styles["user-dashboard__empty-text"]} ${styles["user-dashboard__empty-text--context-sm"]}`}
              >
                Updates could not be loaded right now.
              </p>
            ) : latest.length === 0 ? (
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
