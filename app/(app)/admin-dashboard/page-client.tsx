
"use client";

import styles from "@/app/ui/admin-dashboard/admin-dashboard.module.css";
import { useEffect, useRef, useState } from "react";
import QueueAdmins from "@/app/ui/QueueAdmins";
import EditQueueDetails from "@/app/ui/EditQueueDetails";
import JoinLinks from "@/app/ui/JoinLinks";
import { useSession } from "@/app/lib/SessionContext";
import type { CustomRole, Organization, Queue, QueueEntry } from "@/app/lib/server/types";
import PriorityRoles from "@/app/ui/PriorityRoles";
import { apiRequest } from "@/app/lib/api";
import toolStyles from "@/app/ui/queue-tools/queue-tools.module.css";

type QueueEntriesResponse = {
  serving: QueueEntry[];
  waiting: QueueEntry[];
  pending?: QueueEntry[]; // asked to join a queue that needs approval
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

  // Priority roles of the selected queue (for the roles panel and each person's priority picker).
  const [roles, setRoles] = useState<CustomRole[]>([]);


  async function loadRoles(queueId: string) {
    const result = await apiRequest<CustomRole[]>(`/api/queues/${encodeURIComponent(queueId)}/roles`, "GET");
    setRoles(result.ok && result.data ? result.data : []);
  }

  useEffect(() => {
    if (!selectedQueueId) return;
    let cancelled = false;
    apiRequest<CustomRole[]>(`/api/queues/${encodeURIComponent(selectedQueueId)}/roles`, "GET").then((result) => {
      if (!cancelled) setRoles(result.ok && result.data ? result.data : []);
    });
    return () => {
      cancelled = true;
    };
  }, [selectedQueueId]);

  // Organizations this person owns. Only owners can create, edit, open, close or delete queues.
  const { session, refresh } = useSession();
  const ownedOrgs = session.organizations.filter((org) => org.role === "OWNER");
  const isOwnerOf = (queue: Queue) => ownedOrgs.some((org) => org.orgId === queue.orgId);
  const createOrgId = orgId || ownedOrgs[0]?.orgId || "";

  // Organization filter for the Queue list ("ALL" shows every queue). Every organization the
  // person owns or helps run is listed; clicking one shows only its queues and preselects it
  // for the next queue they create.
  const allOrgs = session.organizations;
  const [orgFilter, setOrgFilter] = useState("ALL");
  const filterOrgId = allOrgs.some((org) => org.orgId === orgFilter) ? orgFilter : "ALL";
  const visibleQueues = filterOrgId === "ALL" ? queues : queues.filter((queue) => queue.orgId === filterOrgId);
  const orgNameOf = (id: string) => allOrgs.find((org) => org.orgId === id)?.name ?? id;

  function chooseOrg(id: string) {
    setOrgFilter(id);
    if (ownedOrgs.some((org) => org.orgId === id)) setOrgId(id);
    const current = queues.find((queue) => queue.queueId === selectedQueueId);
    if (id !== "ALL" && current && current.orgId !== id) setSelectedQueueId(null);
  }

  const [creatingOrg, setCreatingOrg] = useState(false);
  const [orgName, setOrgName] = useState("");
  const [orgSaving, setOrgSaving] = useState(false);
  const [creatingQueue, setCreatingQueue] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadingEntries, setLoadingEntries] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Errors show at the top of the dashboard, so bring them into view when one appears.
  const errorRef = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    if (error) errorRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
  }, [error]);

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
        pending: Array.isArray(responseData.pending)
          ? responseData.pending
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

  // An assistant action can change queues or entries, so reload what is on screen.
  useEffect(() => {
    const onAssistantDataChanged = () => {
      void fetchQueues();
      if (selectedQueueId) void fetchQueueEntries(selectedQueueId);
    };
    window.addEventListener("sq:assistant-data-changed", onAssistantDataChanged);
    return () =>
      window.removeEventListener("sq:assistant-data-changed", onAssistantDataChanged);
  }, [selectedQueueId]);

  // ------------------------------------------------------------
  // Create organization
  // ------------------------------------------------------------

  async function createOrganization(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();

    try {
      setOrgSaving(true);
      setError(null);

      const result = await apiRequest<Organization>("/api/organizations", "POST", {
        name: orgName.trim(),
      });

      // Keep the form open so the name can be fixed without retyping it.
      if (!result.ok || !result.data) {
        setError(result.message ?? "Failed to create organization.");
        return;
      }

      // The new organization is owned by this person; refresh so it and its role arrive,
      // then preselect it for the queue that is created next. If the refresh fails, keep the
      // form open with the name and leave the selection alone: nothing knows the new org yet.
      const refreshed = await refresh();
      if (!refreshed) {
        setError("Organization created, but the page could not refresh. Reload to continue.");
        return;
      }
      setOrgId(result.data.orgId);
      setOrgName("");
      setCreatingOrg(false);
    } catch (err) {
      console.error("Error creating organization:", err);
      setError(err instanceof Error ? err.message : "Failed to create organization.");
    } finally {
      setOrgSaving(false);
    }
  }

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
  // Approve or decline people who asked to join, and set priorities
  // ------------------------------------------------------------

  async function decideRequest(entry: QueueEntry, approve: boolean) {
    setSaving(true);
    setError(null);
    const result = await apiRequest(
      `/api/queues/${encodeURIComponent(entry.queueId)}/entries/${encodeURIComponent(entry.entryId)}/approval`,
      "POST",
      { approve }
    );
    // Reload first: reloading clears messages, so the refusal is shown after it.
    await fetchQueueEntries(entry.queueId);
    if (!result.ok) setError(result.message ?? "Could not update the request.");
    setSaving(false);
  }

  async function setPriority(entry: QueueEntry, roleId: string) {
    setSaving(true);
    setError(null);
    const result = await apiRequest(
      `/api/queues/${encodeURIComponent(entry.queueId)}/entries/${encodeURIComponent(entry.entryId)}/roles`,
      "PUT",
      { roleIds: roleId ? [roleId] : [] }
    );
    await fetchQueueEntries(entry.queueId);
    if (!result.ok) setError(result.message ?? "Could not change the priority.");
    setSaving(false);
  }

  const roleName = (roleId: string | undefined) => roles.find((role) => role.roleId === roleId)?.name;

  // ------------------------------------------------------------
  // Delete organization (owner only). It is only marked deleted in the
  // database; it and its queues disappear from the app and reports.
  // ------------------------------------------------------------

  async function deleteOrganization(orgIdToDelete: string) {
    const name = orgNameOf(orgIdToDelete);
    const count = queues.filter((queue) => queue.orgId === orgIdToDelete).length;
    const sure = window.confirm(
      `Delete "${name}"${count ? ` and its ${count} queue${count === 1 ? "" : "s"}` : ""}? Everyone waiting is taken out of line, and it disappears from the app and reports.`
    );
    if (!sure) return;

    setSaving(true);
    setError(null);
    const result = await apiRequest(`/api/organizations/${encodeURIComponent(orgIdToDelete)}`, "DELETE");
    if (!result.ok) {
      setError(result.message ?? "Failed to delete organization.");
      setSaving(false);
      return;
    }
    setOrgFilter("ALL");
    setOrgId("");
    setSelectedQueueId(null);
    await refresh();
    await fetchQueues();
    setSaving(false);
  }

  // ------------------------------------------------------------
  // Delete queue (owner only)
  // ------------------------------------------------------------

  async function deleteQueue(queue: Queue) {
    const sure = window.confirm(
      `Delete "${queue.name}"? Everyone in it is taken out of line, and it disappears from the app and reports. Deactivate it instead if you might need it again.`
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

        <section
          className={styles["admin-dashboard__orgs"]}
          aria-labelledby="admin-dashboard-orgs-title"
        >
          <h2
            id="admin-dashboard-orgs-title"
            className={styles["admin-dashboard__eyebrow"]}
          >
            Your organizations
          </h2>

          {allOrgs.length === 0 ? (
            <p className={styles["admin-dashboard__orgs-empty"]}>
              Create an organization to start a queue. You will be its owner and
              can invite queue admins.
            </p>
          ) : (
            <>
              <ul className={styles["admin-dashboard__orgs-list"]} aria-label="Show queues from">
                {[{ orgId: "ALL", name: "All organizations", role: "" }, ...allOrgs].map((org) => (
                  <li key={org.orgId}>
                    <button
                      type="button"
                      className={`${toolStyles["queue-tools__org-chip"]} ${
                        filterOrgId === org.orgId ? toolStyles["queue-tools__org-chip--active"] : ""
                      }`}
                      aria-pressed={filterOrgId === org.orgId}
                      onClick={() => chooseOrg(org.orgId)}
                    >
                      {org.name}
                      {org.role === "ADMIN" && <span className={toolStyles["queue-tools__org-role"]}>admin</span>}
                    </button>
                  </li>
                ))}
              </ul>

              {ownedOrgs.some((org) => org.orgId === filterOrgId) && (
                <button
                  type="button"
                  className={toolStyles["queue-tools__danger"]}
                  onClick={() => deleteOrganization(filterOrgId)}
                  disabled={saving}
                >
                  Delete organization
                </button>
              )}
            </>
          )}

          {creatingOrg ? (
            <form
              className={styles["admin-dashboard__create-form"]}
              onSubmit={createOrganization}
            >
              <label className={styles["admin-dashboard__org-name"]}>
                <span className={styles["admin-dashboard__org-name-label"]}>Organization name</span>
                <input
                  className={styles["admin-dashboard__field"]}
                  type="text"
                  placeholder="Organization name"
                  value={orgName}
                  onChange={(e) => setOrgName(e.target.value)}
                  maxLength={100}
                  required
                />
              </label>

              <div className={styles["admin-dashboard__form-actions"]}>
                <button
                  className={styles["admin-dashboard__create-button"]}
                  type="submit"
                  disabled={orgSaving}
                >
                  {orgSaving ? "Creating..." : "Create"}
                </button>

                <button
                  className={styles["admin-dashboard__cancel-button"]}
                  type="button"
                  onClick={() => {
                    setCreatingOrg(false);
                    setOrgName("");
                    setError(null);
                  }}
                  disabled={orgSaving}
                >
                  Cancel
                </button>
              </div>
            </form>
          ) : (
            <button
              className={styles["admin-dashboard__quiet-button"]}
              onClick={() => setCreatingOrg(true)}
            >
              + New organization
            </button>
          )}
        </section>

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
            {visibleQueues.map((queue) => (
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

        {visibleQueues.length === 0 ? (
          <p>
            {filterOrgId === "ALL"
              ? "No queues yet. Create one to manage it here."
              : `${orgNameOf(filterOrgId)} has no queues yet. Create one to manage it here.`}
          </p>
        ) : (
          <ul className={styles["admin-dashboard__panel"]}>
            {visibleQueues.map((queue) => (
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

        {(selectedQueue.requiresApproval || (entries.pending ?? []).length > 0) && (
          <>
            <h3>Waiting for approval ({(entries.pending ?? []).length})</h3>
            {(entries.pending ?? []).length === 0 ? (
              <p>No requests right now.</p>
            ) : (
              <ul className={styles["admin-dashboard__manage-users-list"]}>
                {(entries.pending ?? []).map((entry) => (
                  <li className={styles["admin-dashboard__manage-user"]} key={entry.entryId}>
                    <div>
                      <strong>{entry.userId}</strong>
                      <p>Asked to join: {new Date(entry.joinedAt).toLocaleString()}</p>
                    </div>
                    <div className={toolStyles["queue-tools__entry-actions"]}>
                      <button
                        className={styles["admin-dashboard__manage-button"]}
                        onClick={() => decideRequest(entry, true)}
                        disabled={saving}
                      >
                        Approve
                      </button>
                      <button
                        className={styles["admin-dashboard__remove-button"]}
                        onClick={() => decideRequest(entry, false)}
                        disabled={saving}
                      >
                        Decline
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}

            <div className={styles["admin-dashboard__divider"]}></div>
          </>
        )}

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
                  {roleName(entry.roleIds[0]) && (
                    <span className={toolStyles["queue-tools__badge"]}>{roleName(entry.roleIds[0])}</span>
                  )}

                  <p>Status: {entry.status}</p>

                  <p>
                    Joined: {new Date(entry.joinedAt).toLocaleString()}
                  </p>
                </div>

                <div className={toolStyles["queue-tools__entry-actions"]}>
                  {roles.length > 0 && (
                    <select
                      className={toolStyles["queue-tools__select"]}
                      aria-label={`Priority for ${entry.userId}`}
                      value={entry.roleIds[0] ?? ""}
                      onChange={(e) => setPriority(entry, e.target.value)}
                      disabled={saving}
                    >
                      <option value="">No priority</option>
                      {roles.map((role) => (
                        <option key={role.roleId} value={role.roleId}>
                          {role.name} ({role.priorityWeight})
                        </option>
                      ))}
                    </select>
                  )}

                  <button
                    className={styles["admin-dashboard__remove-button"]}
                    onClick={() => removeUser(entry)}
                    disabled={saving}
                  >
                    Remove
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}

        <PriorityRoles
          queueId={selectedQueue.queueId}
          roles={roles}
          onChanged={async () => {
            await loadRoles(selectedQueue.queueId);
            await fetchQueueEntries(selectedQueue.queueId);
          }}
        />

        <JoinLinks key={`links-${selectedQueue.queueId}`} queueId={selectedQueue.queueId} />

        <QueueAdmins queueId={selectedQueue.queueId} />

        <div className={styles["admin-dashboard__divider"]}></div>

        <p className={styles["admin-dashboard__panel-meta"]}>
          Organization: {orgNameOf(selectedQueue.orgId)}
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

        {/* The message sits in the right-hand column, above the queue view, so nothing moves. */}
        <div style={{ display: "flex", flexDirection: "column", gap: "0.75rem", minWidth: 0 }}>
          {error && (
            <p ref={errorRef} role="alert" style={{ color: "red", padding: "8px" }}>
              {error}
            </p>
          )}

          {selectedQueue ? ManageQueue() : Panel()}
        </div>
      </div>
  );
}
