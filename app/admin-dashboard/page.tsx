"use client";

import styles from "@/app/ui/admin-dashboard/admin-dashboard.module.css";
import AppShell from "@/app/ui/AppShell";
import { useEffect, useRef, useState } from "react";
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
    this.users.push(user);
    this.currQueueLength = this.currQueueLength + 1;

    const res = await fetch("api/userQueue", {
      method: "POST",
      headers: {"Content-Type":"application/json"},
      body: JSON.stringify({
        queueId: "q67" + this.id,
        userId: "u67",
        roleIds: []
      })
    });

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

export default function Page() {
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
    // try {
      const fetchQueues = async () => {
      const queueRes = await (fetch("../api/getQueues"));
      
      // if (!queueRes.ok) {
      //   throw new Error("Failed to fetch queues");
      // }

      const data: queueTest[] = await queueRes.json();
      setTestQueues(data);
      console.log(data);
    // } catch (error) {
    //   console.error("LOLLLL", error);
    // } finally {
    //   console.log("bozo");
    // }
    }
  // }
  fetchQueues();
}, []);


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


  function QueueList() {
    return (
      <div className={styles["admin-dashboard__queue-pane"]}>
          <p className={styles["admin-dashboard__eyebrow"]}>Admin</p>
          <h1 className={styles["admin-dashboard__queue-list-title"]} onClick={() => setSelectedQueueId(null)}>Queue list</h1>
          {creatingQueue ? (
          <form className={styles["admin-dashboard__create-form"]} onSubmit={createQueue}>
            <input
              className={styles["admin-dashboard__field"]}
              type="text"
              placeholder="Queue name"
              value={queueName}
              onChange={(e) => setQueueName(e.target.value)}
              required
            />

            <textarea
              className={styles["admin-dashboard__field"]}
              placeholder="Description"
              value={queueDescription}
              onChange={(e) => setQueueDescription(e.target.value)}
              required
            />

            <input
              className={styles["admin-dashboard__field"]}
              type="number"
              placeholder="Expected duration (minutes)"
              value={expectedDuration}
              onChange={(e) => setExpectedDuration(e.target.value)}
              min="1"
              required
            />

            <div className={styles["admin-dashboard__form-actions"]}>
              <button className={styles["admin-dashboard__create-button"]} type="submit">
                Create
              </button>

              <button
                className={styles["admin-dashboard__cancel-button"]}
                type="button"
                onClick={() => setCreatingQueue(false)}
              >
                Cancel
              </button>
            </div>
          </form>
        ) : (
          <button
            className={styles["admin-dashboard__create-queue-button"]}
            onClick={() => setCreatingQueue(true)}
          >
            + Create queue
          </button>
        )}
          <ul className={styles["admin-dashboard__queue-list"]}>
            {queues.map((queue) => (
              <li
                key={queue.id}
                className={`${styles["admin-dashboard__queue-item"]} ${
                  queue.id === selectedQueueId ? styles["admin-dashboard__queue-item--active"] : ""
                }`}
                onClick={() => setSelectedQueueId(queue.id)}>
                {queue.name}
              </li>
            ))}
          </ul>
      </div>
    )
  }

  function Panel() {
    return (
      <div className={styles["admin-dashboard__content"]}>
          <div className={styles["admin-dashboard__content-header"]}>
            <h2 className={styles["admin-dashboard__content-title"]}>Overview</h2>
            <p className={styles["admin-dashboard__content-hint"]}>
              Select a queue to manage it, or create a new one.
            </p>
          </div>

          <ul className={styles["admin-dashboard__panel"]}>
            {queues.map((queue) => (
              <li key={queue.id} className={styles["admin-dashboard__panel-item"]}>
                <div className={styles["admin-dashboard__panel-item-info"]}>
                  <p className={styles["admin-dashboard__panel-name"]}>{queue.name}</p>
                  <p className={styles["admin-dashboard__panel-meta"]}>{"ID: " + queue.id}</p>
                  <p className={styles["admin-dashboard__panel-meta"]}>
                    {queue.expectedDuration + " minute wait"}
                  </p>
                  <span
                    className={`${styles["admin-dashboard__pill"]} ${
                      queue.open ? styles["admin-dashboard__pill--open"] : styles["admin-dashboard__pill--closed"]
                    }`}
                  >
                    {queue.open ? "Open" : "Closed"}
                  </span>
                </div>

                <div className={styles["admin-dashboard__panel-item-buttons"]}>
                  <button className={styles["admin-dashboard__quiet-button"]} onClick={() => updateQueueStatus(queue)}>
                    {queue.open ? "Close" : "Open"}
                  </button>
                  <button className={styles["admin-dashboard__manage-button"]} onClick={() => setSelectedQueueId(queue.id)}>
                    Manage queue
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </div>
    )
  }

  function ManageQueue() {
    return (
      <div className={styles["admin-dashboard__content"]}>
        <button
          className={styles["admin-dashboard__back-button"]}
          onClick={() => setSelectedQueueId(null)}
        >
          ← All queues
        </button>

        <div className={styles["admin-dashboard__manage-title"]}>
          <h2 className={styles["admin-dashboard__manage-name"]}>{selectedQueue?.name}</h2>
          <span className={styles["admin-dashboard__panel-meta"]}>{"ID: " + selectedQueue?.id}</span>
        </div>
        <p className={styles["admin-dashboard__description"]}>{selectedQueue?.description}</p>
        <div className={styles["admin-dashboard__divider"]}></div>
        <div className={styles["admin-dashboard__queue-status-info"]}>
          <span
            className={`${styles["admin-dashboard__pill"]} ${
              selectedQueue?.open ? styles["admin-dashboard__pill--open"] : styles["admin-dashboard__pill--closed"]
            }`}
          >
            {selectedQueue?.open ? "Open" : "Closed"}
          </span>
          <span className={styles["admin-dashboard__stat-pill"]}>
            {selectedQueue?.currQueueLength + " in line"}
          </span>
          <span className={styles["admin-dashboard__stat-pill"]}>
            {selectedQueue?.expectedDuration + " minute wait"}
          </span>
          <span className={styles["admin-dashboard__stat-pill"]}>
            Current user:{" "}
            {selectedQueue?.currentUser ? selectedQueue.currentUser.name : "None"}
          </span>
        </div>
        <div className={styles["admin-dashboard__queue-actions"]}>
          <button className={styles["admin-dashboard__manage-button"]} onClick={selectedQueue?.serviceNextUser}>Service next user</button>
          <button className={styles["admin-dashboard__quiet-button"]} onClick={() => selectedQueue?.addUser(new User(Date.now(), "TestUser"))}>Add test user</button>
        </div>
        <ul className={styles["admin-dashboard__manage-users-list"]}>
          {selectedQueue?.users.map((user) => (
            <li className={styles["admin-dashboard__manage-user"]} key={user.id}>
              {user.name}
              <button className={styles["admin-dashboard__remove-button"]} onClick={() => selectedQueue.removeUser(user)}>Remove</button>
            </li>
          ))}
        </ul>
      </div>
    )
  }

  return (
    // must always return a root!
    <AppShell>
      <div className={styles["admin-dashboard"]}>
        <QueueList/>
        {selectedQueue ? (
          <ManageQueue/>
        ) : (
          <Panel />
        )}
      </div>
    </AppShell>
  );
}