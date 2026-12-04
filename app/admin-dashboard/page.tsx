
"use client";

import styles from "@/app/ui/admin-dashboard/admin-dashboard.module.css";
import AppShell from "@/app/ui/AppShell";
import { useEffect, useState } from "react";
import type { Queue } from "../lib/server/types";

export default function Page() {
  const [queues, setQueues] = useState<Queue[]>([]);
  const [selectedQueueId, setSelectedQueueId] = useState<string | null>(null);

  // Create form state
  const [expectedDuration, setExpectedDuration] = useState("");
  const [queueName, setQueueName] = useState("");
  const [queueDescription, setQueueDescription] = useState("");
  const [orgId, setOrgId] = useState("");
  const [creatingQueue, setCreatingQueue] = useState(false);

  // Page state
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const selectedQueue = queues.find(
    (queue) => queue.queueId === selectedQueueId
  );

  // ------------------------------------------------------------
  // Fetch queues from SQLite through the API
  // ------------------------------------------------------------

  async function fetchQueues() {
    try {
      setError(null);

      const response = await fetch("/api/getQueues", {
        method: "GET",
        cache: "no-store",
      });

      if (!response.ok) {
        throw new Error("Failed to retrieve queues.");
      }

      const data: Queue[] = await response.json();

      setQueues(data);
    } catch (err) {
      console.error("Error fetching queues:", err);
      setError(
        err instanceof Error ? err.message : "An unexpected error occurred."
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    fetchQueues();
  }, []);

  // ------------------------------------------------------------
  // Create a queue
  // ------------------------------------------------------------

  async function createQueue(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();

    if (!orgId.trim()) {
      setError("An organization ID is required.");
      return;
    }

    try {
      setSaving(true);
      setError(null);

      const response = await fetch("/api/addQueue", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          orgId: orgId.trim(),
          name: queueName.trim(),
          description: queueDescription.trim(),
          expectedDurationMinutes: Number(expectedDuration),
          priorityLevel: "LOW",
          maxCapacity: 50,
        }),
      });

      if (!response.ok) {
        const result = await response.json().catch(() => null);
        throw new Error(result?.error || "Failed to create queue.");
      }

      // Reload the queues from SQLite instead of adding a local object.
      await fetchQueues();

      setQueueName("");
      setQueueDescription("");
      setExpectedDuration("");
      setCreatingQueue(false);
    } catch (err) {
      console.error("Error creating queue:", err);
      setError(
        err instanceof Error ? err.message : "Failed to create queue."
      );
    } finally {
      setSaving(false);
    }
  }

  // ------------------------------------------------------------
  // Update a queue
  // ------------------------------------------------------------

  async function updateQueue(
    queueId: string,
    changes: Partial<
      Pick<
        Queue,
        | "name"
        | "description"
        | "expectedDurationMinutes"
        | "priorityLevel"
        | "isOpen"
        | "isActive"
        | "maxCapacity"
      >
    >
  ) {
    try {
      setSaving(true);
      setError(null);

      const response = await fetch("/api/editQueue", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          queueId,
          ...changes,
        }),
      });

      if (!response.ok) {
        const result = await response.json().catch(() => null);
        throw new Error(result?.error || "Failed to update queue.");
      }

      await fetchQueues();
    } catch (err) {
      console.error("Error updating queue:", err);
      setError(
        err instanceof Error ? err.message : "Failed to update queue."
      );
    } finally {
      setSaving(false);
    }
  }

  // ------------------------------------------------------------
  // Open / close a queue
  // ------------------------------------------------------------

  async function updateQueueStatus(queue: Queue) {
    await updateQueue(queue.queueId, {
      isOpen: !queue.isOpen,
    });
  }

  // ------------------------------------------------------------
  // Activate / deactivate a queue
  // ------------------------------------------------------------

  async function toggleQueueActive(queue: Queue) {
    const nextActiveState = !queue.isActive;

    await updateQueue(queue.queueId, {
      isActive: nextActiveState,
      // An inactive queue should also be closed.
      isOpen: nextActiveState ? queue.isOpen : false,
    });
  }

  // ------------------------------------------------------------
  // Queue list / sidebar
  // ------------------------------------------------------------

  function QueueList() {
    return (
      <div className={styles["admin-dashboard__queue-pane"]}>
        <p className={styles["admin-dashboard__eyebrow"]}>Admin</p>

        <h1
          className={styles["admin-dashboard__queue-list-title"]}
          onClick={() => setSelectedQueueId(null)}
        >
          Queue list
        </h1>

        {creatingQueue ? (
          <form
            className={styles["admin-dashboard__create-form"]}
            onSubmit={createQueue}
          >
            <input
              className={styles["admin-dashboard__field"]}
              type="text"
              placeholder="Queue name"
              value={queueName}
              onChange={(e) => setQueueName(e.target.value)}
              maxLength={100}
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
              type="text"
              placeholder="Organization ID"
              value={orgId}
              onChange={(e) => setOrgId(e.target.value)}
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
              <button
                className={styles["admin-dashboard__create-button"]}
                type="submit"
                disabled={saving}
              >
                {saving ? "Creating..." : "Create"}
              </button>

              <button
                className={styles["admin-dashboard__cancel-button"]}
                type="button"
                onClick={() => {
                  setCreatingQueue(false);
                  setError(null);
                }}
                disabled={saving}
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
              key={queue.queueId}
              className={`${styles["admin-dashboard__queue-item"]} ${
                queue.queueId === selectedQueueId
                  ? styles["admin-dashboard__queue-item--active"]
                  : ""
              }`}
              onClick={() => setSelectedQueueId(queue.queueId)}
            >
              {queue.name}
            </li>
          ))}
        </ul>
      </div>
    );
  }

  // ------------------------------------------------------------
  // Dashboard overview
  // ------------------------------------------------------------

  function Panel() {
    return (
      <div className={styles["admin-dashboard__content"]}>
        <div className={styles["admin-dashboard__content-header"]}>
          <h2 className={styles["admin-dashboard__content-title"]}>
            Overview
          </h2>

          <p className={styles["admin-dashboard__content-hint"]}>
            Select a queue to manage it, or create a new one.
          </p>
        </div>

        {loading ? (
          <p>Loading queues...</p>
        ) : queues.length === 0 ? (
          <p>No queues have been created yet.</p>
        ) : (
          <ul className={styles["admin-dashboard__panel"]}>
            {queues.map((queue) => (
              <li
                key={queue.queueId}
                className={styles["admin-dashboard__panel-item"]}
              >
                <div className={styles["admin-dashboard__panel-item-info"]}>
                  <p className={styles["admin-dashboard__panel-name"]}>
                    {queue.name}
                  </p>

                  <p className={styles["admin-dashboard__panel-meta"]}>
                    {"ID: " + queue.queueId}
                  </p>

                  <p className={styles["admin-dashboard__panel-meta"]}>
                    {queue.expectedDurationMinutes + " minute wait"}
                  </p>

                  <p className={styles["admin-dashboard__panel-meta"]}>
                    {"Capacity: " + queue.maxCapacity}
                  </p>

                  <span
                    className={`${styles["admin-dashboard__pill"]} ${
                      queue.isActive && queue.isOpen
                        ? styles["admin-dashboard__pill--open"]
                        : styles["admin-dashboard__pill--closed"]
                    }`}
                  >
                    {!queue.isActive
                      ? "Inactive"
                      : queue.isOpen
                        ? "Open"
                        : "Closed"}
                  </span>
                </div>

                <div
                  className={styles["admin-dashboard__panel-item-buttons"]}
                >
                  <button
                    className={styles["admin-dashboard__quiet-button"]}
                    onClick={() => updateQueueStatus(queue)}
                    disabled={saving || !queue.isActive}
                  >
                    {queue.isOpen ? "Close" : "Open"}
                  </button>

                  <button
                    className={styles["admin-dashboard__manage-button"]}
                    onClick={() => setSelectedQueueId(queue.queueId)}
                  >
                    Manage queue
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    );
  }

  // ------------------------------------------------------------
  // Manage an individual queue
  // ------------------------------------------------------------

  function ManageQueue() {
    if (!selectedQueue) {
      return (
        <div className={styles["admin-dashboard__content"]}>
          <p>Queue not found.</p>

          <button
            className={styles["admin-dashboard__back-button"]}
            onClick={() => setSelectedQueueId(null)}
          >
            ← All queues
          </button>
        </div>
      );
    }

    return (
      <div className={styles["admin-dashboard__content"]}>
        <button
          className={styles["admin-dashboard__back-button"]}
          onClick={() => setSelectedQueueId(null)}
        >
          ← All queues
        </button>

        <div className={styles["admin-dashboard__manage-title"]}>
          <h2 className={styles["admin-dashboard__manage-name"]}>
            {selectedQueue.name}
          </h2>

          <span className={styles["admin-dashboard__panel-meta"]}>
            {"ID: " + selectedQueue.queueId}
          </span>
        </div>

        <p className={styles["admin-dashboard__description"]}>
          {selectedQueue.description}
        </p>

        <div className={styles["admin-dashboard__divider"]}></div>

        <div className={styles["admin-dashboard__queue-status-info"]}>
          <span
            className={`${styles["admin-dashboard__pill"]} ${
              selectedQueue.isActive && selectedQueue.isOpen
                ? styles["admin-dashboard__pill--open"]
                : styles["admin-dashboard__pill--closed"]
            }`}
          >
            {!selectedQueue.isActive
              ? "Inactive"
              : selectedQueue.isOpen
                ? "Open"
                : "Closed"}
          </span>

          <span className={styles["admin-dashboard__stat-pill"]}>
            {selectedQueue.expectedDurationMinutes + " minute wait"}
          </span>

          <span className={styles["admin-dashboard__stat-pill"]}>
            {"Capacity: " + selectedQueue.maxCapacity}
          </span>

          <span className={styles["admin-dashboard__stat-pill"]}>
            {"Priority: " + selectedQueue.priorityLevel}
          </span>
        </div>

        <div className={styles["admin-dashboard__queue-actions"]}>
          <button
            className={styles["admin-dashboard__manage-button"]}
            onClick={() => updateQueueStatus(selectedQueue)}
            disabled={saving || !selectedQueue.isActive}
          >
            {selectedQueue.isOpen ? "Close queue" : "Open queue"}
          </button>

          <button
            className={styles["admin-dashboard__quiet-button"]}
            onClick={() => toggleQueueActive(selectedQueue)}
            disabled={saving}
          >
            {selectedQueue.isActive
              ? "Deactivate queue"
              : "Reactivate queue"}
          </button>
        </div>

        <div className={styles["admin-dashboard__divider"]}></div>

        <p className={styles["admin-dashboard__panel-meta"]}>
          Organization ID: {selectedQueue.orgId}
        </p>

        <p className={styles["admin-dashboard__panel-meta"]}>
          Service ID: {selectedQueue.serviceId}
        </p>

        <p className={styles["admin-dashboard__panel-meta"]}>
          Created: {new Date(selectedQueue.createdAt).toLocaleString()}
        </p>
      </div>
    );
  }

  // ------------------------------------------------------------
  // Main page
  // ------------------------------------------------------------

  return (
    <AppShell>
      <div className={styles["admin-dashboard"]}>
        <QueueList />

        {error && (
          <p role="alert" style={{ color: "red", padding: "8px" }}>
            {error}
          </p>
        )}

        {selectedQueue ? <ManageQueue /> : <Panel />}
      </div>
    </AppShell>
  );
}
