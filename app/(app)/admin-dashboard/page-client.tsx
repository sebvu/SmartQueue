
"use client";

import styles from "@/app/ui/admin-dashboard/admin-dashboard.module.css";
import { useEffect, useState } from "react";
import QueueAdmins from "@/app/ui/QueueAdmins";
import EditQueueDetails from "@/app/ui/EditQueueDetails";
import JoinLinks from "@/app/ui/JoinLinks";
import { useSession } from "@/app/lib/SessionContext";
import type { Queue, QueueEntry } from "@/app/lib/server/types";

type QueueEntriesResponse = {
  serving: QueueEntry[];
  waiting: QueueEntry[];
};

export default function Page() {
  const [queues, setQueues] = useState<Queue[]>([]);
  const [selectedQueueId, setSelectedQueueId] = useState<string | null>(null);

  const [entries, setEntries] = useState<QueueEntriesResponse>({
    serving: [],
    waiting: [],
  });

  const [expectedDuration, setExpectedDuration] = useState("");
  const [queueName, setQueueName] = useState("");
  const [queueDescription, setQueueDescription] = useState("");
  const [orgId, setOrgId] = useState("");
  const [priorityLevel, setPriorityLevel] = useState<Queue["priorityLevel"]>("MEDIUM");

  // Organizations this person owns. Only owners can create, edit, open, close or delete queues.
  const { session } = useSession();
  const ownedOrgs = session.organizations.filter((org) => org.role === "OWNER");
  const isOwnerOf = (queue: Queue) => ownedOrgs.some((org) => org.orgId === queue.orgId);
  const createOrgId = orgId || ownedOrgs[0]?.orgId || "";

  const [creatingQueue, setCreatingQueue] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadingEntries, setLoadingEntries] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const selectedQueue = queues.find(
    (queue) => queue.queueId === selectedQueueId
  );

  // ------------------------------------------------------------
  // Fetch queues
  // ------------------------------------------------------------

  async function fetchQueues() {
    try {
      const response = await fetch("/api/getQueues", {
        cache: "no-store",
      });

      if (!response.ok) {
        const result = await response.json().catch(() => null);
        throw new Error(result?.error || "Failed to retrieve queues.");
      }

      const data: Queue[] = await response.json();
      setQueues(data);
    } catch (err) {
      console.error("Error fetching queues:", err);

      setError(
        err instanceof Error ? err.message : "Failed to retrieve queues."
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    fetchQueues();
  }, []);

  // ------------------------------------------------------------
  // Fetch entries for the selected queue
  // ------------------------------------------------------------

  async function fetchQueueEntries(queueId: string) {
    try {
      setLoadingEntries(true);
      setError(null);

      const response = await fetch(
        `/api/queueEntries?queueId=${encodeURIComponent(queueId)}`,
        {
          cache: "no-store",
        }
      );

      if (!response.ok) {
        const result = await response.json().catch(() => null);
        throw new Error(
          result?.error || "Failed to retrieve queue entries."
        );
      }

      const data: unknown = await response.json();

      // Validate the response so an unexpected API response
      // cannot cause entries.serving or entries.waiting to crash.
      if (!data || typeof data !== "object" || Array.isArray(data)) {
        throw new Error("Invalid queue entries response from the server.");
      }

      const responseData = data as Partial<QueueEntriesResponse>;

      setEntries({
        serving: Array.isArray(responseData.serving)
          ? responseData.serving
          : [],
        waiting: Array.isArray(responseData.waiting)
          ? responseData.waiting
          : [],
      });
    } catch (err) {
      console.error("Error fetching queue entries:", err);

      setEntries({
        serving: [],
        waiting: [],
      });

      setError(
        err instanceof Error
          ? err.message
          : "Failed to retrieve queue entries."
      );
    } finally {
      setLoadingEntries(false);
    }
  }

  useEffect(() => {
    if (selectedQueueId) {
      fetchQueueEntries(selectedQueueId);
    } else {
      setEntries({
        serving: [],
        waiting: [],
      });
      setLoadingEntries(false);
    }
  }, [selectedQueueId]);

  // ------------------------------------------------------------
  // Create queue
  // ------------------------------------------------------------

  async function createQueue(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();

    if (!createOrgId) {
      setError("Choose an organization.");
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
          orgId: createOrgId,
          name: queueName.trim(),
          description: queueDescription.trim(),
          expectedDurationMinutes: Number(expectedDuration),
          priorityLevel,
          maxCapacity: 50,
        }),
      });

      if (!response.ok) {
        const result = await response.json().catch(() => null);
        throw new Error(result?.error || "Failed to create queue.");
      }

      const newQueue: Queue = await response.json();

      await fetchQueues();

      setSelectedQueueId(newQueue.queueId);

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
  // Update queue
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
  // Open / close queue
  // ------------------------------------------------------------

  async function updateQueueStatus(queue: Queue) {
    await updateQueue(queue.queueId, {
      isOpen: !queue.isOpen,
    });
  }

  // ------------------------------------------------------------
  // Activate / deactivate queue
  // ------------------------------------------------------------

  async function toggleQueueActive(queue: Queue) {
    await updateQueue(queue.queueId, {
      isActive: !queue.isActive,
      isOpen: queue.isActive ? false : queue.isOpen,
    });
  }

  // ------------------------------------------------------------
  // Delete queue (owner only)
  // ------------------------------------------------------------

  async function deleteQueue(queue: Queue) {
    const sure = window.confirm(
      `Delete "${queue.name}" for good? Everyone in it is removed, and its visits leave the reports. Deactivate it instead if you might need it again.`
    );
    if (!sure) return;

    try {
      setSaving(true);
      setError(null);

      const response = await fetch(`/api/queues/${encodeURIComponent(queue.queueId)}`, { method: "DELETE" });

      if (!response.ok) {
        const result = await response.json().catch(() => null);
        throw new Error(result?.error?.message || "Failed to delete queue.");
      }

      setSelectedQueueId(null);
      await fetchQueues();
    } catch (err) {
      console.error("Error deleting queue:", err);
      setError(err instanceof Error ? err.message : "Failed to delete queue.");
    } finally {
      setSaving(false);
    }
  }

  // ------------------------------------------------------------
  // Serve next person
  // ------------------------------------------------------------

  async function serviceNextUser() {
    if (!selectedQueue) return;

    try {
      setSaving(true);
      setError(null);

      const response = await fetch("/api/serveUser", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          queueId: selectedQueue.queueId,
        }),
      });

      if (!response.ok) {
        const result = await response.json().catch(() => null);
        throw new Error(result?.error || "Failed to serve next person.");
      }

      // Reload the database entries after advancing the queue.
      await fetchQueueEntries(selectedQueue.queueId);
    } catch (err) {
      console.error("Error serving next person:", err);

      setError(
        err instanceof Error ? err.message : "Failed to serve next person."
      );
    } finally {
      setSaving(false);
    }
  }

  // ------------------------------------------------------------
  // Remove person from queue
  // ------------------------------------------------------------

  async function removeUser(entry: QueueEntry) {
    if (!selectedQueue) return;

    try {
      setSaving(true);
      setError(null);

      const response = await fetch("/api/removeUser", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          userId: entry.userId,
          queueId: selectedQueue.queueId,
        }),
      });

      if (!response.ok) {
        const result = await response.json().catch(() => null);
        throw new Error(result?.error || "Failed to remove user.");
      }

      await fetchQueueEntries(selectedQueue.queueId);
    } catch (err) {
      console.error("Error removing user:", err);

      setError(
        err instanceof Error ? err.message : "Failed to remove user."
      );
    } finally {
      setSaving(false);
    }
  }

  // ------------------------------------------------------------
  // Queue list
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

            <select
              className={styles["admin-dashboard__field"]}
              aria-label="Organization"
              value={createOrgId}
              onChange={(e) => setOrgId(e.target.value)}
              required
            >
              {ownedOrgs.map((org) => (
                <option key={org.orgId} value={org.orgId}>
                  {org.name}
                </option>
              ))}
            </select>

            <select
              className={styles["admin-dashboard__field"]}
              aria-label="Priority level"
              value={priorityLevel}
              onChange={(e) => setPriorityLevel(e.target.value as Queue["priorityLevel"])}
            >
              <option value="LOW">Low priority</option>
              <option value="MEDIUM">Medium priority</option>
              <option value="HIGH">High priority</option>
            </select>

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
                onClick={() => setCreatingQueue(false)}
                disabled={saving}
              >
                Cancel
              </button>
            </div>
          </form>
        ) : ownedOrgs.length > 0 ? (
          <button
            className={styles["admin-dashboard__create-queue-button"]}
            onClick={() => setCreatingQueue(true)}
          >
            + Create queue
          </button>
        ) : null}

        {loading ? (
          <p>Loading queues...</p>
        ) : (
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
        )}
      </div>
    );
  }

  // ------------------------------------------------------------
  // Overview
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

        {queues.length === 0 ? (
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
                    {queue.expectedDurationMinutes} minute wait
                  </p>

                  <p className={styles["admin-dashboard__panel-meta"]}>
                    Capacity: {queue.maxCapacity}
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
  // Manage queue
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

    // Always use safe arrays when accessing queue entries.
    const servingEntries = entries.serving ?? [];
    const waitingEntries = entries.waiting ?? [];

    const currentUser = servingEntries[0] ?? null;
    const totalWaiting = waitingEntries.length;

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
            {totalWaiting} in line
          </span>

          <span className={styles["admin-dashboard__stat-pill"]}>
            {selectedQueue.expectedDurationMinutes} minute wait
          </span>

          <span className={styles["admin-dashboard__stat-pill"]}>
            Current user: {currentUser ? currentUser.userId : "None"}
          </span>
        </div>

        <div className={styles["admin-dashboard__queue-actions"]}>
          <button
            className={styles["admin-dashboard__manage-button"]}
            onClick={serviceNextUser}
            disabled={
              saving ||
              !selectedQueue.isActive ||
              (!currentUser && totalWaiting === 0)
            }
          >
            {saving ? "Processing..." : "Service next user"}
          </button>

          {isOwnerOf(selectedQueue) && (
            <>
              <button
                className={styles["admin-dashboard__quiet-button"]}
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
                {selectedQueue.isActive ? "Deactivate" : "Reactivate"}
              </button>

              <EditQueueDetails
                key={selectedQueue.queueId}
                queue={selectedQueue}
                onSaved={fetchQueues}
              />

              <button
                className={styles["admin-dashboard__remove-button"]}
                onClick={() => deleteQueue(selectedQueue)}
                disabled={saving}
              >
                Delete queue
              </button>
            </>
          )}
        </div>

        <div className={styles["admin-dashboard__divider"]}></div>

        <h3>Currently being served</h3>

        {loadingEntries ? (
          <p>Loading entries...</p>
        ) : currentUser ? (
          <div className={styles["admin-dashboard__manage-user"]}>
            <div>
              <strong>{currentUser.userId}</strong>
              <p>Status: {currentUser.status}</p>
            </div>

            <span>Serving</span>
          </div>
        ) : (
          <p>No one is currently being served.</p>
        )}

        <div className={styles["admin-dashboard__divider"]}></div>

        <h3>Waiting list ({totalWaiting})</h3>

        {loadingEntries ? (
          <p>Loading entries...</p>
        ) : waitingEntries.length === 0 ? (
          <p>No users are waiting in this queue.</p>
        ) : (
          <ul className={styles["admin-dashboard__manage-users-list"]}>
            {waitingEntries.map((entry, index) => (
              <li
                className={styles["admin-dashboard__manage-user"]}
                key={entry.entryId}
              >
                <div>
                  <strong>
                    {index + 1}. {entry.userId}
                  </strong>

                  <p>Status: {entry.status}</p>

                  <p>
                    Joined: {new Date(entry.joinedAt).toLocaleString()}
                  </p>
                </div>

                <button
                  className={styles["admin-dashboard__remove-button"]}
                  onClick={() => removeUser(entry)}
                  disabled={saving}
                >
                  Remove
                </button>
              </li>
            ))}
          </ul>
        )}

        <JoinLinks key={`links-${selectedQueue.queueId}`} queueId={selectedQueue.queueId} />

        <QueueAdmins queueId={selectedQueue.queueId} />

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
      <div className={styles["admin-dashboard"]}>
        {QueueList()}

        {error && (
          <p role="alert" style={{ color: "red", padding: "8px" }}>
            {error}
          </p>
        )}

        {selectedQueue ? ManageQueue() : Panel()}
      </div>
  );
}
