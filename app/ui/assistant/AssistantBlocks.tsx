"use client";

import Link from "next/link";

import { useAssistant } from "@/app/lib/AssistantContext";
import { ENTRY_STATUS_LABELS } from "@/app/lib/assistantScreens";
import type { AssistantActionView, AssistantBlock } from "@/app/lib/assistantTypes";
import { formatTime, formatWait } from "@/app/lib/format";
import { useSession } from "@/app/lib/SessionContext";
import styles from "./assistant.module.css";

const OUTCOME_LABELS = {
  served: "Served",
  left: "Left",
  removed: "Removed",
} as const;

const ROLE_LABELS = { USER: "User", ADMIN: "Admin" } as const;
const PROVIDER_LABELS = { GOOGLE: "Google", APPLE: "Apple", GENERAL: "Email" } as const;

function formatDate(value: string): string {
  return new Date(value).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

function view(action: AssistantActionView): AssistantActionView {
  return action;
}

export default function AssistantBlocks({ block }: { block: AssistantBlock }) {
  const { session } = useSession();
  const { runAction } = useAssistant();

  if (block.kind === "status") {
    if (!block.entries.length) {
      return <p className={styles["card"]}>You are not in a queue right now.</p>;
    }

    return (
      <ul className={styles["cards"]} aria-label="Your queue status">
        {block.entries.map((entry, index) => (
          <li
            key={`${entry.queueId}-${index}`}
            className={`${styles["card"]} ${
              entry.almostReady ? styles["card--almost"] : ""
            }`}
          >
            <p className={styles["card__eyebrow"]}>Your queue</p>
            <h3 className={styles["card__title"]}>{entry.queueName}</h3>
            <p
              className={`${styles["card__status"]} ${
                entry.almostReady ? styles["card__status--almost"] : ""
              }`}
            >
              {ENTRY_STATUS_LABELS[entry.status] ?? entry.status}
            </p>

            {(entry.position !== null || entry.waitMinutes !== null) && (
              <dl className={styles["facts"]}>
                {entry.position !== null && (
                  <div>
                    <dt className={styles["fact__label"]}>Position</dt>
                    <dd className={styles["fact__value"]}>{entry.position}</dd>
                  </div>
                )}
                {entry.waitMinutes !== null && (
                  <div>
                    <dt className={styles["fact__label"]}>Estimated wait</dt>
                    <dd>{formatWait(entry.waitMinutes)}</dd>
                  </div>
                )}
              </dl>
            )}

            <Link href="/queue-status" className={styles["card__link"]}>
              Open status
            </Link>
          </li>
        ))}
      </ul>
    );
  }

  if (block.kind === "queues") {
    if (!block.items.length) {
      return <p className={styles["card"]}>No open queues are available right now.</p>;
    }

    return (
      <ul className={styles["cards"]} aria-label="Queues">
        {block.items.map((queue) => {
          const alreadyIn = session.activeEntries.some(
            ({ entry }) => entry.queueId === queue.queueId
          );
          const reason = queue.isFull
            ? "This queue is full."
            : !queue.isOpen
              ? "This queue is closed."
              : alreadyIn
                ? "You are already in this queue."
                : undefined;
          const disabled = Boolean(reason);

          return (
            <li key={queue.queueId} className={styles["card"]}>
              <h3 className={styles["card__title"]}>{queue.name}</h3>
              {queue.description && (
                <p className={styles["card__text"]}>{queue.description}</p>
              )}
              <p className={styles["card__meta"]}>
                {formatWait(queue.waitMinutes)} wait
                <span aria-hidden="true"> · </span>
                {queue.length} {queue.length === 1 ? "person" : "people"} waiting
                {(!queue.isOpen || queue.isFull) && (
                  <>
                    <span aria-hidden="true"> · </span>
                    <span className={styles["card__closed"]}>
                      {queue.isFull ? "Full" : "Closed"}
                    </span>
                  </>
                )}
              </p>
              <button
                type="button"
                className={`${styles["chip"]} ${styles["chip--primary"]}`}
                disabled={disabled}
                title={reason}
                onClick={() =>
                  void runAction(
                    { type: "join", queueId: queue.queueId },
                    "Join",
                    view({
                      type: "join",
                      queueId: queue.queueId,
                      label: "Join",
                      tone: "primary",
                    })
                  )
                }
              >
                Join
              </button>
            </li>
          );
        })}
      </ul>
    );
  }

  if (block.kind === "notifications") {
    return (
      <section className={styles["card"]} aria-label="Notifications">
        {block.items.length === 0 ? (
          <p className={styles["card__text"]}>No notifications yet.</p>
        ) : (
          <>
            <ul className={styles["list"]}>
              {block.items.map((notification) => (
                <li key={notification.id} className={styles["list__item"]}>
                  <span className={styles["list__body"]}>
                    <span className={styles["list__message"]}>
                      {!notification.read && (
                        <>
                          <span
                            className={styles["unread-dot"]}
                            aria-hidden="true"
                          />
                          <span className="sr-only">Unread: </span>
                        </>
                      )}
                      {notification.message}
                    </span>
                    <time
                      className={styles["list__meta"]}
                      dateTime={notification.createdAt}
                    >
                      {formatTime(notification.createdAt)}
                    </time>
                  </span>
                </li>
              ))}
            </ul>
            <button
              type="button"
              className={`${styles["chip"]} ${styles["chip--ghost"]}`}
              disabled={block.unreadCount === 0}
              onClick={() =>
                void runAction(
                  { type: "mark_read_all" },
                  "Mark all read",
                  view({ type: "mark_read_all", label: "Mark all read", tone: "ghost" })
                )
              }
            >
              Mark all read
            </button>
          </>
        )}
      </section>
    );
  }

  if (block.kind === "history") {
    if (!block.items.length) {
      return <p className={styles["card"]}>No past visits yet.</p>;
    }

    return (
      <ul className={styles["card"]} aria-label="Queue history">
        {block.items.map((item, index) => (
          <li key={`${item.queueName}-${item.endedAt}-${index}`} className={styles["list__row"]}>
            <span className={styles["list__body"]}>
              <span className={styles["list__message"]}>{item.queueName}</span>
              <span className={styles["list__meta"]}>
                {OUTCOME_LABELS[item.outcome]}
                <span aria-hidden="true"> · </span>
                <time dateTime={item.endedAt}>{formatDate(item.endedAt)}</time>
              </span>
            </span>
          </li>
        ))}
      </ul>
    );
  }

  if (block.kind === "approvals") {
    if (!block.items.length) {
      return <p className={styles["card"]}>No approvals are waiting.</p>;
    }

    return (
      <ul className={styles["cards"]} aria-label="Waiting approvals">
        {block.items.map((approval) => (
          <li key={approval.entryId} className={styles["card"]}>
            <h3 className={styles["card__title"]}>{approval.personName}</h3>
            <p className={styles["card__meta"]}>
              {approval.queueName}
              <span aria-hidden="true"> · </span>
              <time dateTime={approval.joinedAt}>{formatTime(approval.joinedAt)}</time>
            </p>
            <div className={styles["chip-row"]}>
              <button
                type="button"
                className={`${styles["chip"]} ${styles["chip--primary"]}`}
                onClick={() =>
                  void runAction(
                    {
                      type: "approve",
                      queueId: approval.queueId,
                      entryId: approval.entryId,
                    },
                    "Approve",
                    view({
                      type: "approve",
                      queueId: approval.queueId,
                      entryId: approval.entryId,
                      label: "Approve",
                      tone: "primary",
                    })
                  )
                }
              >
                Approve
              </button>
              <button
                type="button"
                className={`${styles["chip"]} ${styles["chip--danger"]}`}
                onClick={() =>
                  void runAction(
                    {
                      type: "decline",
                      queueId: approval.queueId,
                      entryId: approval.entryId,
                    },
                    "Decline",
                    view({
                      type: "decline",
                      queueId: approval.queueId,
                      entryId: approval.entryId,
                      label: "Decline",
                      tone: "danger",
                    })
                  )
                }
              >
                Decline
              </button>
            </div>
          </li>
        ))}
      </ul>
    );
  }

  if (block.kind === "reports") {
    return (
      <ul className={styles["cards"]} aria-label="Reports">
        {block.items.map((report) => (
          <li key={report.report} className={styles["card"]}>
            <h3 className={styles["card__title"]}>{report.label}</h3>
            <p className={styles["card__text"]}>{report.description}</p>
            <div className={styles["chip-row"]}>
              {(["csv", "pdf"] as const).map((format) => (
                <a
                  key={format}
                  className={`${styles["chip"]} ${styles["chip--ghost"]}`}
                  href={`/api/admin/reports?type=${report.report}&format=${format}`}
                  download
                >
                  Download {format.toUpperCase()}
                </a>
              ))}
            </div>
          </li>
        ))}
      </ul>
    );
  }

  if (block.kind === "profile") {
    return (
      <dl className={`${styles["card"]} ${styles["facts"]}`}>
        <div>
          <dt className={styles["fact__label"]}>Name</dt>
          <dd className={styles["fact__value"]}>{block.name}</dd>
        </div>
        <div>
          <dt className={styles["fact__label"]}>Role</dt>
          <dd>{ROLE_LABELS[block.role as keyof typeof ROLE_LABELS] ?? block.role}</dd>
        </div>
        <div>
          <dt className={styles["fact__label"]}>Sign-in provider</dt>
          <dd>
            {PROVIDER_LABELS[block.provider as keyof typeof PROVIDER_LABELS] ??
              block.provider}
          </dd>
        </div>
        <div>
          <dt className={styles["fact__label"]}>Phone</dt>
          <dd>{block.hasPhone ? "On file" : "Not added"}</dd>
        </div>
      </dl>
    );
  }

  const toneClass =
    block.tone === "success"
      ? styles["notice--success"]
      : block.tone === "error"
        ? styles["notice--error"]
        : styles["notice--info"];

  return (
    <p
      className={`${styles["notice"]} ${toneClass}`}
      role={block.tone === "error" ? "alert" : "status"}
    >
      {block.text}
    </p>
  );
}