"use client";

import styles from "@/app/ui/admin-dashboard/admin-dashboard.module.css";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useSession } from "@/app/ui/SessionProvider";
import type { Queue } from "../lib/server/types";

class User {
  id: number;
  name: string;
  constructor(id: number, name: string) {
    this.id = id;
    this.name = name;
  }
}

class QueueOld {
  id: number;
  name: string;
  currQueueLength: number;
  open: boolean;
  users: User[];
  currentUser: User | null;
  expectedDuration: number;
  description: string;
  constructor(id: number, name: string, description: string, expectedDuration: number) {
    this.id = id;
    this.name = name;
    this.currQueueLength = 0;
    this.open = true;
    this.users = [];
    this.currentUser = null;
    this.description = description;
    this.expectedDuration = expectedDuration;
  }

  async addUser(user: User) {
    // The session-backed join endpoint resolves the caller from the cookie, so
    // only the queue id is needed here.
    const res = await fetch(`api/queues/q67${this.id}/join`, {
      method: "POST",
    });

    if (!res.ok) return;

    this.users.push(user);
    this.currQueueLength = this.currQueueLength + 1;
  }

  removeUser(user: User) {
    this.users = this.users.filter((currentUser) => currentUser !== user);
    this.currQueueLength = this.currQueueLength - 1;
  }

  async serviceNextUser() {
    // this.users.pop();
    // this.currQueueLength = this.users.length;

    const res = await fetch("api/serveUser", {
      method: "PATCH",
      headers: {"Content-Type": "application/json"},
      body: JSON.stringify({
        userId: "u67",
        queueId: "q671"
      })
    })
  }
}

interface queueTest {
    queue_id: number;
    org_id: number;
    name: string;
    description: string;
    expected_duration_minutes: number;
    priority_level: string;
    is_active: boolean;
    max_capacity: number;
    is_gated: boolean;
    waitlist_enabled: boolean;
    geofence_enabled: boolean;
    target_latitude: number | null;
    target_longitude: number | null;
    allowed_radius_meters: number;
    created_at: string;
}


type QueueListProps = {
  queues: QueueOld[];
  creatingQueue: boolean;
  queueName: string;
  queueDescription: string;
  expectedDuration: string;
  onSelectQueue: (id: number | null) => void;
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
            key={queue.id}
            className={`${styles["admin-dashboard__queue-item"]} ${styles["admin-dashboard__queue-item--context-sm"]}`}
            onClick={() => onSelectQueue(queue.id)}
          >
            {queue.name}
          </li>
        ))}
      </ul>
    </aside>
  );
}

type PanelProps = {
  queues: QueueOld[];
  onUpdateStatus: (queue: QueueOld) => void;
  onSelectQueue: (id: number) => void;
};

function Panel({ queues, onUpdateStatus, onSelectQueue }: PanelProps) {
  return (
    <section className={styles["admin-dashboard__content"]}>
      <ul className={styles["admin-dashboard__queue-panel"]}>
        {queues.map((queue) => (
          <li key={queue.id} className={`card ${styles["admin-dashboard__panel-item"]}`}>
            <div className={`${styles["admin-dashboard__panel-info"]} ${styles["admin-dashboard__panel-info--context-sm"]}`}>
              <p>{"Name: " + queue.name}</p>
              <p>{"ID: " + queue.id}</p>
              <p>{"Status: " + (queue.open ? "Open" : "Closed")}</p>
              <p>{queue.expectedDuration + " minute wait"}</p>
            </div>

            <div className={styles["admin-dashboard__panel-buttons"]}>
              <button className="button button--secondary" onClick={() => onUpdateStatus(queue)}>Open/Close</button>
              <button className="button button--secondary" onClick={() => onSelectQueue(queue.id)}>Manage Queue</button>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}

type ManageQueueProps = {
  queue: QueueOld | undefined;
  currentUserName: string;
};

function ManageQueue({ queue, currentUserName }: ManageQueueProps) {
  return (
    <section className={styles["admin-dashboard__content"]}>
      <div className={`${styles["admin-dashboard__manage-title"]} ${styles["admin-dashboard__manage-title--context-xl"]}`}>
        <span>{queue?.name}</span>
        <span>{"ID: " + queue?.id}</span>
      </div>
      <div className={`${styles["admin-dashboard__description"]} ${styles["admin-dashboard__description--context-md"]}`}>Description: {queue?.description}</div>
      <div className={styles["admin-dashboard__divider"]}></div>
      <div className={`${styles["admin-dashboard__status-info"]} ${styles["admin-dashboard__status-info--context-sm"]}`}>
        <p>{queue?.open ? "Open" : "Closed"}</p>
        <p>{queue?.currQueueLength + " in Line"}</p>
        <p>{queue?.expectedDuration + " minute wait"}</p>
        <p>{"Current User: " + (queue?.currentUser ? queue?.currentUser : "None")}</p>
      </div>
      <div className={styles["admin-dashboard__actions"]}>
        <button className="button button--primary" onClick={queue?.serviceNextUser}>Service Next User</button>
        <button className="button button--secondary" onClick={() => queue?.addUser(new User(Date.now(), currentUserName || "TestUser"))}>Add TestUser</button>
      </div>
      <ul className={styles["admin-dashboard__users-list"]}>
        {queue?.users.map((user) => (
          <li
            key={user.id}
            className={`${styles["admin-dashboard__user"]} ${styles["admin-dashboard__user--context-sm"]}`}
          >
            {user.name}
            <button className="button button--danger" onClick={() => queue.removeUser(user)}>Remove</button>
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
  const [queues, setQueues] = useState<QueueOld[]>([]);
  const [selectedQueueId, setSelectedQueueId] = useState<number | null>(null);
  const [expectedDuration, setExpectedDuration] = useState("");
  const [creatingQueue, setCreatingQueue] = useState(false);
  const [queueName, setQueueName] = useState("");
  const [queueDescription, setQueueDescription] = useState("");
  const [testQueues, setTestQueues] = useState<queueTest[]>([]);
  const selectedQueue = queues.find((queue) => queue.id === selectedQueueId);

  const currQueueId = useRef(1);

  useEffect(() => {
    // Ordinary users can still open this route directly, so skip the legacy
    // queue fetch until the session confirms an administrator.
    if (loading || !isAdmin) return;

    const fetchQueues = async () => {
      const queueRes = await fetch("../api/getQueues");

      const data: queueTest[] = await queueRes.json();
      setTestQueues(data);
    };

    fetchQueues();
  }, [isAdmin, loading]);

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

    const newQueue = new QueueOld(
      currQueueId.current,
      queueName,
      queueDescription,
      Number(expectedDuration),
    );

    const res = await fetch("../api/addQueue", {
      method: "POST",
      headers: {"Content-Type": "application/json"},
      body: JSON.stringify({
        queueId: `q67${currQueueId.current}`,
        orgId: "o0",
        name: queueName,
        description: queueDescription,
        expectedDuration: Number(expectedDuration),
        priorityLevel: "LOW",
        maxCapacity: 50
      })
    });

    currQueueId.current += 1;

    setQueues((currentQueues) => [
      ...currentQueues,
      newQueue,
    ]);

    setQueueName("");
    setQueueDescription("");
    setExpectedDuration("");
    setCreatingQueue(false);
  }

  function deleteQueue(id: number) {
    setQueues((currentQueues) => currentQueues.filter((queue) => queue.id !== id))
  }

  async function updateQueueStatus(queue: QueueOld) {
    queue.open = (queue.open ? false : true);
    const res = await fetch("api/editQueue", {
      method: "PATCH",
      headers: {"Content-Type": "application/json"},
      body: JSON.stringify({
        queueId: `q67${queue.id}`,
        isOpen: queue.open,
      })
    })
  }


  return (
    // must always return a root!
    <main className={`page ${styles["admin-dashboard"]}`}>
      <QueueList
        queues={queues}
        creatingQueue={creatingQueue}
        queueName={queueName}
        queueDescription={queueDescription}
        expectedDuration={expectedDuration}
        onSelectQueue={setSelectedQueueId}
        onCreateQueue={createQueue}
        onCancelCreate={() => setCreatingQueue(false)}
        onStartCreate={() => setCreatingQueue(true)}
        onNameChange={setQueueName}
        onDescriptionChange={setQueueDescription}
        onDurationChange={setExpectedDuration}
      />
      {selectedQueue ? (
        <ManageQueue queue={selectedQueue} currentUserName={user?.name ?? ""} />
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
