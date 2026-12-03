"use client";

import styles from "@/app/ui/admin-dashboard/admin-dashboard.module.css";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useSession } from "@/app/ui/SessionProvider";
import { apiRequest } from "../lib/api";
import type { ApiQueueListItem } from "../lib/apiMappers";
import type { PublicUser, Queue } from "../lib/server/types";

// The admin screen layers waitlist data on top of the shared server queue shape
// until the entries endpoint exists.
type QueueUser = Pick<PublicUser, "userId" | "name">;

type AdminQueue = Queue & {
  queueLength: number;
  users: QueueUser[];
  currentUser: QueueUser | null;
};

// `/api/queues` returns the full queue plus live length/estimate/full stats.
type ApiAdminQueueListItem = ApiQueueListItem &
  Pick<Queue, "serviceId" | "orgId" | "isActive" | "maxCapacity" | "createdAt">;

// The waitlist fields stay local placeholders until the entries endpoint exists.
function toAdminQueue(item: ApiAdminQueueListItem): AdminQueue {
  return {
    queueId: item.queueId,
    serviceId: item.serviceId,
    orgId: item.orgId,
    name: item.name,
    description: item.description,
    expectedDurationMinutes: item.expectedDurationMinutes,
    priorityLevel: item.priorityLevel,
    isActive: item.isActive,
    isOpen: item.isOpen,
    maxCapacity: item.maxCapacity,
    createdAt: item.createdAt,
    queueLength: item.queueLength,
    users: [],
    currentUser: null,
  };
}

type QueueListProps = {
  queues: AdminQueue[];
  creatingQueue: boolean;
  createError: string | null;
  queueName: string;
  queueDescription: string;
  expectedDuration: string;
  onSelectQueue: (id: string | null) => void;
  onCreateQueue: (e: React.FormEvent<HTMLFormElement>) => void;
  onCancelCreate: () => void;
  onStartCreate: () => void;
  onNameChange: (value: string) => void;
  onDescriptionChange: (value: string) => void;
  onDurationChange: (value: string) => void;
};

function QueueList({
  queues,
  creatingQueue,
  createError,
  queueName,
  queueDescription,
  expectedDuration,
  onSelectQueue,
  onCreateQueue,
  onCancelCreate,
  onStartCreate,
  onNameChange,
  onDescriptionChange,
  onDurationChange,
}: QueueListProps) {
  return (
    <aside className={`card ${styles["admin-dashboard__queue-list-container"]}`}>
      <h1
        className={`${styles["admin-dashboard__queue-heading"]} ${styles["admin-dashboard__queue-heading--context-md"]}`}
        onClick={() => onSelectQueue(null)}
      >
        Queue List
      </h1>
      {creatingQueue ? (
        <form className={styles["admin-dashboard__form"]} onSubmit={onCreateQueue}>
          <div className="form-field">
            <label className="form-field__label" htmlFor="admin-queue-name">
              Queue name
            </label>
            <input
              id="admin-queue-name"
              className="form-field__input"
              type="text"
              placeholder="Queue name"
              value={queueName}
              onChange={(e) => onNameChange(e.target.value)}
              required
            />
          </div>

          <div className="form-field">
            <label className="form-field__label" htmlFor="admin-queue-description">
              Description
            </label>
            <textarea
              id="admin-queue-description"
              className="form-field__input"
              placeholder="Description"
              value={queueDescription}
              onChange={(e) => onDescriptionChange(e.target.value)}
              required
            />
          </div>

          <div className="form-field">
            <label className="form-field__label" htmlFor="admin-queue-duration">
              Expected duration (minutes)
            </label>
            <input
              id="admin-queue-duration"
              className="form-field__input"
              type="number"
              placeholder="Expected duration (minutes)"
              value={expectedDuration}
              onChange={(e) => onDurationChange(e.target.value)}
              min="1"
              required
            />
          </div>

          {createError ? (
            <p
              role="alert"
              className={`${styles["admin-dashboard__form-error"]} ${styles["admin-dashboard__form-error--context-sm"]}`}
            >
              {createError}
            </p>
          ) : null}

          <button type="submit" className="button button--primary">
            Create
          </button>

          <button
            type="button"
            className="button button--secondary"
            onClick={onCancelCreate}
          >
            Cancel
          </button>
        </form>
      ) : (
        <button
          className={`button button--primary ${styles["admin-dashboard__create"]}`}
          onClick={onStartCreate}
        >
          Create Queue
        </button>
      )}
      <ul className={styles["admin-dashboard__queue-list"]}>
        {queues.map((queue) => (
          <li
            key={queue.queueId}
            className={`${styles["admin-dashboard__queue-item"]} ${styles["admin-dashboard__queue-item--context-sm"]}`}
            onClick={() => onSelectQueue(queue.queueId)}
          >
            {queue.name}
          </li>
        ))}
      </ul>
    </aside>
  );
}

type PanelProps = {
  queues: AdminQueue[];
  onUpdateStatus: (queue: AdminQueue) => void;
  onSelectQueue: (id: string) => void;
};

function Panel({ queues, onUpdateStatus, onSelectQueue }: PanelProps) {
  return (
    <section className={styles["admin-dashboard__content"]}>
      <ul className={styles["admin-dashboard__queue-panel"]}>
        {queues.map((queue) => (
          <li key={queue.queueId} className={`card ${styles["admin-dashboard__panel-item"]}`}>
            <div className={`${styles["admin-dashboard__panel-info"]} ${styles["admin-dashboard__panel-info--context-sm"]}`}>
              <p>{"Name: " + queue.name}</p>
              <p>{"ID: " + queue.queueId}</p>
              <p>{"Status: " + (queue.isOpen ? "Open" : "Closed")}</p>
              <p>{queue.expectedDurationMinutes + " minute wait"}</p>
            </div>

            <div className={styles["admin-dashboard__panel-buttons"]}>
              <button className="button button--secondary" onClick={() => onUpdateStatus(queue)}>Open/Close</button>
              <button className="button button--secondary" onClick={() => onSelectQueue(queue.queueId)}>Manage Queue</button>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}

type ManageQueueProps = {
  queue: AdminQueue | undefined;
  currentUserName: string;
  onServiceNext: () => void;
  onAddUser: () => void;
  onRemoveUser: (user: QueueUser) => void;
};

function ManageQueue({
  queue,
  currentUserName,
  onServiceNext,
  onAddUser,
  onRemoveUser,
}: ManageQueueProps) {
  return (
    <section className={styles["admin-dashboard__content"]}>
      <div className={`${styles["admin-dashboard__manage-title"]} ${styles["admin-dashboard__manage-title--context-xl"]}`}>
        <span>{queue?.name}</span>
        <span>{"ID: " + queue?.queueId}</span>
      </div>
      <div className={`${styles["admin-dashboard__description"]} ${styles["admin-dashboard__description--context-md"]}`}>Description: {queue?.description}</div>
      <div className={styles["admin-dashboard__divider"]}></div>
      <div className={`${styles["admin-dashboard__status-info"]} ${styles["admin-dashboard__status-info--context-sm"]}`}>
        <p>{queue?.isOpen ? "Open" : "Closed"}</p>
        <p>{queue?.queueLength + " in Line"}</p>
        <p>{queue?.expectedDurationMinutes + " minute wait"}</p>
        <p>{"Current User: " + (queue?.currentUser?.name ?? "None")}</p>
      </div>
      <div className={styles["admin-dashboard__actions"]}>
        <button className="button button--primary" onClick={onServiceNext}>Service Next User</button>
        <button className="button button--secondary" onClick={onAddUser}>{`Add ${currentUserName || "TestUser"}`}</button>
      </div>
      <ul className={styles["admin-dashboard__users-list"]}>
        {queue?.users.map((user) => (
          <li
            key={user.userId}
            className={`${styles["admin-dashboard__user"]} ${styles["admin-dashboard__user--context-sm"]}`}
          >
            {user.name}
            <button className="button button--danger" onClick={() => onRemoveUser(user)}>Remove</button>
          </li>
        ))}
      </ul>
    </section>
  );
}

type NoAdminAccessProps = {
  signedIn: boolean;
};

function NoAdminAccess({ signedIn }: NoAdminAccessProps) {
  return (
    <main className={`page ${styles["admin-dashboard--denied"]}`}>
      <section
        className={`empty-state ${styles["admin-dashboard__denied"]}`}
        role="status"
        aria-live="polite"
      >
        <svg
          className={styles["admin-dashboard__denied-icon"]}
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <rect x="3" y="11" width="18" height="11" rx="2" />
          <path d="M7 11V7a5 5 0 0 1 10 0v4" />
        </svg>
        <h1
          className={`${styles["admin-dashboard__denied-title"]} ${styles["admin-dashboard__denied-title--context-xl"]}`}
        >
          Admin access required
        </h1>
        <p
          className={`${styles["admin-dashboard__denied-text"]} ${styles["admin-dashboard__denied-text--context-md"]}`}
        >
          {signedIn
            ? "Your account does not have administrator permissions, so there are no admin queues to show here."
            : "Sign in with an administrator account to manage queues and waitlists."}
        </p>
        <Link
          href={signedIn ? "/user-dashboard" : "/registration"}
          className={`button button--secondary ${styles["admin-dashboard__denied-link"]}`}
        >
          {signedIn ? "Back to dashboard" : "Go to sign in"}
        </Link>
      </section>
    </main>
  );
}

export default function Page() {
  const { user, role, loading } = useSession();
  const isAdmin = role === "ADMIN";
  const [queues, setQueues] = useState<AdminQueue[]>([]);
  const [selectedQueueId, setSelectedQueueId] = useState<string | null>(null);
  const [expectedDuration, setExpectedDuration] = useState("");
  const [creatingQueue, setCreatingQueue] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);
  const [queueName, setQueueName] = useState("");
  const [queueDescription, setQueueDescription] = useState("");
  const selectedQueue = queues.find((queue) => queue.queueId === selectedQueueId);
  // Creation still uses the legacy route, which needs an organization id. Until
  // `/api/auth/me` exposes owned orgs, the first loaded queue's org is the best
  // available source and keeps us off the old hard-coded "o0".
  const orgId = queues[0]?.orgId ?? null;

  useEffect(() => {
    // Ordinary users can still open this route directly, so skip the queue
    // fetch until the session confirms an administrator.
    if (loading || !isAdmin) return;

    let cancelled = false;

    const fetchQueues = async () => {
      const result = await apiRequest<ApiAdminQueueListItem[]>("/api/queues", "GET");
      if (cancelled || !result.ok || !result.data) return;
      setQueues(result.data.map(toAdminQueue));
    };

    fetchQueues();

    return () => {
      cancelled = true;
    };
  }, [isAdmin, loading]);

  async function refreshQueues() {
    const result = await apiRequest<ApiAdminQueueListItem[]>("/api/queues", "GET");
    if (!result.ok || !result.data) return;
    setQueues(result.data.map(toAdminQueue));
  }

  if (loading) {
    return (
      <main className={`page ${styles["admin-dashboard--denied"]}`}>
        <section
          className="empty-state"
          role="status"
          aria-live="polite"
          aria-busy="true"
        >
          <p className={styles["admin-dashboard__denied-text--context-md"]}>
            Checking admin access…
          </p>
        </section>
      </main>
    );
  }

  if (!isAdmin) {
    return <NoAdminAccess signedIn={Boolean(user)} />;
  }


  async function createQueue(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();

    if (!orgId) {
      setCreateError("No organization is available to create a queue in yet.");
      return;
    }

    setCreateError(null);

    // Omit queueId so the server generates it; the legacy route only assigns one
    // when the body does not already include it. On success we reload the list so
    // every displayed id and org id comes from the server.
    const res = await fetch("../api/addQueue", {
      method: "POST",
      headers: {"Content-Type": "application/json"},
      body: JSON.stringify({
        orgId,
        name: queueName,
        description: queueDescription,
        expectedDurationMinutes: Number(expectedDuration),
        priorityLevel: "LOW",
        maxCapacity: 50
      })
    });

    if (!res.ok) {
      const body = (await res.json().catch(() => null)) as { error?: string } | null;
      setCreateError(body?.error ?? "Could not create the queue.");
      return;
    }

    await refreshQueues();

    setQueueName("");
    setQueueDescription("");
    setExpectedDuration("");
    setCreatingQueue(false);
  }

  function deleteQueue(id: string) {
    setQueues((currentQueues) => currentQueues.filter((queue) => queue.queueId !== id))
  }

  async function updateQueueStatus(queue: AdminQueue) {
    const isOpen = !queue.isOpen;
    await fetch("api/editQueue", {
      method: "PATCH",
      headers: {"Content-Type": "application/json"},
      body: JSON.stringify({
        queueId: queue.queueId,
        isOpen,
      })
    })
    setQueues((currentQueues) =>
      currentQueues.map((currentQueue) =>
        currentQueue.queueId === queue.queueId
          ? { ...currentQueue, isOpen }
          : currentQueue,
      ),
    );
  }

  async function addUser(queue: AdminQueue | undefined) {
    if (!queue) return;

    // The session-backed join endpoint resolves the caller from the cookie, so
    // only the queue id is needed here. Its response carries the real account id.
    const res = await fetch(`api/queues/${queue.queueId}/join`, {
      method: "POST",
    });

    if (!res.ok) return;

    const body = (await res.json().catch(() => null)) as
      | { data?: { entry?: { userId?: string } } }
      | null;
    const joinedUserId = body?.data?.entry?.userId ?? user?.userId;

    if (!joinedUserId) return;

    const nextUser: QueueUser = {
      userId: joinedUserId,
      name: user?.name ?? "TestUser",
    };
    setQueues((currentQueues) =>
      currentQueues.map((currentQueue) =>
        currentQueue.queueId === queue.queueId
          ? {
              ...currentQueue,
              users: [...currentQueue.users, nextUser],
              queueLength: currentQueue.queueLength + 1,
            }
          : currentQueue,
      ),
    );
  }

  function removeUser(queue: AdminQueue | undefined, removedUser: QueueUser) {
    if (!queue) return;

    setQueues((currentQueues) =>
      currentQueues.map((currentQueue) =>
        currentQueue.queueId === queue.queueId
          ? {
              ...currentQueue,
              users: currentQueue.users.filter(
                (currentUser) => currentUser.userId !== removedUser.userId,
              ),
              queueLength: Math.max(0, currentQueue.queueLength - 1),
            }
          : currentQueue,
      ),
    );
  }

  async function serviceNextUser(queue: AdminQueue | undefined) {
    if (!queue) return;

    // The legacy route advances the server-side line and ignores any user id, so
    // only the queue is sent instead of the old fake "u67".
    await fetch("api/serveUser", {
      method: "PATCH",
      headers: {"Content-Type": "application/json"},
      body: JSON.stringify({
        queueId: queue.queueId,
      }),
    });
  }

  return (
    // must always return a root!
    <main className={`page ${styles["admin-dashboard"]}`}>
      <QueueList
        queues={queues}
        creatingQueue={creatingQueue}
        createError={createError}
        queueName={queueName}
        queueDescription={queueDescription}
        expectedDuration={expectedDuration}
        onSelectQueue={setSelectedQueueId}
        onCreateQueue={createQueue}
        onCancelCreate={() => {
          setCreatingQueue(false);
          setCreateError(null);
        }}
        onStartCreate={() => {
          setCreatingQueue(true);
          setCreateError(null);
        }}
        onNameChange={setQueueName}
        onDescriptionChange={setQueueDescription}
        onDurationChange={setExpectedDuration}
      />
      {selectedQueue ? (
        <ManageQueue
          queue={selectedQueue}
          currentUserName={user?.name ?? ""}
          onServiceNext={() => serviceNextUser(selectedQueue)}
          onAddUser={() => addUser(selectedQueue)}
          onRemoveUser={(removedUser) => removeUser(selectedQueue, removedUser)}
        />
      ) : (
        <Panel
          queues={queues}
          onUpdateStatus={updateQueueStatus}
          onSelectQueue={setSelectedQueueId}
        />
      )}
    </main>
  );
}
