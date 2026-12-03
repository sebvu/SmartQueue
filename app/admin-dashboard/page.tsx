"use client";

import styles from "@/app/ui/admin-dashboard/admin-dashboard.module.css";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useSession } from "@/app/ui/SessionProvider";
import { apiRequest } from "../lib/api";
import type { ApiQueueListItem } from "../lib/apiMappers";
import type { PriorityLevel, PublicUser, Queue } from "../lib/server/types";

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
  submittingQueue: boolean;
  createError: string | null;
  queueName: string;
  queueDescription: string;
  expectedDuration: string;
  priorityLevel: PriorityLevel;
  maxCapacity: string;
  onSelectQueue: (id: string | null) => void;
  onCreateQueue: (e: React.FormEvent<HTMLFormElement>) => void;
  onCancelCreate: () => void;
  onStartCreate: () => void;
  onNameChange: (value: string) => void;
  onDescriptionChange: (value: string) => void;
  onDurationChange: (value: string) => void;
  onPriorityChange: (value: PriorityLevel) => void;
  onCapacityChange: (value: string) => void;
};

function QueueList({
  queues,
  creatingQueue,
  submittingQueue,
  createError,
  queueName,
  queueDescription,
  expectedDuration,
  priorityLevel,
  maxCapacity,
  onSelectQueue,
  onCreateQueue,
  onCancelCreate,
  onStartCreate,
  onNameChange,
  onDescriptionChange,
  onDurationChange,
  onPriorityChange,
  onCapacityChange,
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

          <div className="form-field">
            <label className="form-field__label" htmlFor="admin-queue-priority">
              Priority
            </label>
            <select
              id="admin-queue-priority"
              className="form-field__input"
              value={priorityLevel}
              onChange={(e) => onPriorityChange(e.target.value as PriorityLevel)}
            >
              <option value="LOW">Low</option>
              <option value="MEDIUM">Medium</option>
              <option value="HIGH">High</option>
            </select>
          </div>

          <div className="form-field">
            <label className="form-field__label" htmlFor="admin-queue-capacity">
              Max capacity
            </label>
            <input
              id="admin-queue-capacity"
              className="form-field__input"
              type="number"
              placeholder="Max capacity"
              value={maxCapacity}
              onChange={(e) => onCapacityChange(e.target.value)}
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

          <button type="submit" className="button button--primary" disabled={submittingQueue}>
            {submittingQueue ? "Creating..." : "Create"}
          </button>

          <button
            type="button"
            className="button button--secondary"
            onClick={onCancelCreate}
            disabled={submittingQueue}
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
  updatingStatusId: string | null;
  statusError: string | null;
  confirmingDeleteId: string | null;
  deletingQueueId: string | null;
  deleteError: string | null;
  onUpdateStatus: (queue: AdminQueue) => void;
  onSelectQueue: (id: string) => void;
  onRequestDelete: (id: string) => void;
  onCancelDelete: () => void;
  onDeleteQueue: (queue: AdminQueue) => void;
};

function Panel({
  queues,
  updatingStatusId,
  statusError,
  confirmingDeleteId,
  deletingQueueId,
  deleteError,
  onUpdateStatus,
  onSelectQueue,
  onRequestDelete,
  onCancelDelete,
  onDeleteQueue,
}: PanelProps) {
  return (
    <section className={styles["admin-dashboard__content"]}>
      {statusError ? (
        <p
          role="alert"
          className={`${styles["admin-dashboard__status-error"]} ${styles["admin-dashboard__status-error--context-sm"]}`}
        >
          {statusError}
        </p>
      ) : null}
      {deleteError ? (
        <p
          role="alert"
          className={`${styles["admin-dashboard__status-error"]} ${styles["admin-dashboard__status-error--context-sm"]}`}
        >
          {deleteError}
        </p>
      ) : null}
      {queues.length === 0 ? (
        <section className={`empty-state ${styles["admin-dashboard__empty"]}`} role="status" aria-live="polite">
          <h2 className={`${styles["admin-dashboard__empty-title"]} ${styles["admin-dashboard__empty-title--context-lg"]}`}>
            No active queues
          </h2>
          <p className={`${styles["admin-dashboard__empty-text"]} ${styles["admin-dashboard__empty-text--context-sm"]}`}>
            Deactivated queues stop accepting visitors and are hidden from this list. Create a new queue to keep
            managing a line.
          </p>
        </section>
      ) : (
        <ul className={styles["admin-dashboard__queue-panel"]}>
          {queues.map((queue) => {
            const isUpdating = updatingStatusId === queue.queueId;
            const isDeleting = deletingQueueId === queue.queueId;
            const isConfirmingDelete = confirmingDeleteId === queue.queueId;

            return (
              <li key={queue.queueId} className={`card ${styles["admin-dashboard__panel-item"]}`}>
                <div className={`${styles["admin-dashboard__panel-info"]} ${styles["admin-dashboard__panel-info--context-sm"]}`}>
                  <p>{"Name: " + queue.name}</p>
                  <p>{"ID: " + queue.queueId}</p>
                  <p>{"Status: " + (queue.isOpen ? "Open" : "Closed")}</p>
                  <p>{queue.expectedDurationMinutes + " minute wait"}</p>
                </div>

                <div className={styles["admin-dashboard__panel-buttons"]}>
                  <button
                    className="button button--secondary"
                    onClick={() => onUpdateStatus(queue)}
                    disabled={isUpdating || isDeleting}
                  >
                    {isUpdating ? "Saving..." : queue.isOpen ? "Close Queue" : "Open Queue"}
                  </button>
                  <button
                    className="button button--secondary"
                    onClick={() => onSelectQueue(queue.queueId)}
                    disabled={isDeleting}
                  >
                    Manage Queue
                  </button>
                  {isConfirmingDelete ? (
                    <div className={`${styles["admin-dashboard__confirm"]} ${styles["admin-dashboard__confirm--context-sm"]}`}>
                      <p className={styles["admin-dashboard__confirm-text"]}>Deactivate this queue?</p>
                      <div className={styles["admin-dashboard__confirm-actions"]}>
                        <button
                          className="button button--danger"
                          onClick={() => onDeleteQueue(queue)}
                          disabled={isDeleting}
                        >
                          {isDeleting ? "Deactivating..." : "Confirm"}
                        </button>
                        <button
                          className="button button--secondary"
                          onClick={onCancelDelete}
                          disabled={isDeleting}
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  ) : (
                    <button
                      className="button button--danger"
                      onClick={() => onRequestDelete(queue.queueId)}
                      disabled={isDeleting}
                    >
                      Deactivate
                    </button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

type ManageQueueProps = {
  queue: AdminQueue | undefined;
  currentUserName: string;
  confirmingDelete: boolean;
  deleting: boolean;
  deleteError: string | null;
  editing: boolean;
  savingEdit: boolean;
  editError: string | null;
  editName: string;
  editDescription: string;
  editDuration: string;
  editPriority: PriorityLevel;
  editCapacity: string;
  onServiceNext: () => void;
  onAddUser: () => void;
  onRemoveUser: (user: QueueUser) => void;
  onRequestDelete: () => void;
  onCancelDelete: () => void;
  onDeleteQueue: () => void;
  onStartEdit: () => void;
  onCancelEdit: () => void;
  onSaveEdit: (e: React.FormEvent<HTMLFormElement>) => void;
  onEditNameChange: (value: string) => void;
  onEditDescriptionChange: (value: string) => void;
  onEditDurationChange: (value: string) => void;
  onEditPriorityChange: (value: PriorityLevel) => void;
  onEditCapacityChange: (value: string) => void;
};

function ManageQueue({
  queue,
  currentUserName,
  confirmingDelete,
  deleting,
  deleteError,
  editing,
  savingEdit,
  editError,
  editName,
  editDescription,
  editDuration,
  editPriority,
  editCapacity,
  onServiceNext,
  onAddUser,
  onRemoveUser,
  onRequestDelete,
  onCancelDelete,
  onDeleteQueue,
  onStartEdit,
  onCancelEdit,
  onSaveEdit,
  onEditNameChange,
  onEditDescriptionChange,
  onEditDurationChange,
  onEditPriorityChange,
  onEditCapacityChange,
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
      {deleteError ? (
        <p
          role="alert"
          className={`${styles["admin-dashboard__status-error"]} ${styles["admin-dashboard__status-error--context-sm"]}`}
        >
          {deleteError}
        </p>
      ) : null}
      {editing ? (
        <form
          className={styles["admin-dashboard__edit-form"]}
          onSubmit={onSaveEdit}
        >
          <div className="form-field">
            <label className="form-field__label" htmlFor="admin-queue-edit-name">
              Queue name
            </label>
            <input
              id="admin-queue-edit-name"
              className="form-field__input"
              type="text"
              value={editName}
              onChange={(e) => onEditNameChange(e.target.value)}
              required
            />
          </div>

          <div className="form-field">
            <label className="form-field__label" htmlFor="admin-queue-edit-description">
              Description
            </label>
            <textarea
              id="admin-queue-edit-description"
              className="form-field__input"
              value={editDescription}
              onChange={(e) => onEditDescriptionChange(e.target.value)}
              required
            />
          </div>

          <div className="form-field">
            <label className="form-field__label" htmlFor="admin-queue-edit-duration">
              Expected duration (minutes)
            </label>
            <input
              id="admin-queue-edit-duration"
              className="form-field__input"
              type="number"
              value={editDuration}
              onChange={(e) => onEditDurationChange(e.target.value)}
              min="1"
              required
            />
          </div>

          <div className="form-field">
            <label className="form-field__label" htmlFor="admin-queue-edit-priority">
              Priority
            </label>
            <select
              id="admin-queue-edit-priority"
              className="form-field__input"
              value={editPriority}
              onChange={(e) => onEditPriorityChange(e.target.value as PriorityLevel)}
            >
              <option value="LOW">Low</option>
              <option value="MEDIUM">Medium</option>
              <option value="HIGH">High</option>
            </select>
          </div>

          <div className="form-field">
            <label className="form-field__label" htmlFor="admin-queue-edit-capacity">
              Max capacity
            </label>
            <input
              id="admin-queue-edit-capacity"
              className="form-field__input"
              type="number"
              value={editCapacity}
              onChange={(e) => onEditCapacityChange(e.target.value)}
              min="1"
              required
            />
          </div>

          {editError ? (
            <p
              role="alert"
              className={`${styles["admin-dashboard__form-error"]} ${styles["admin-dashboard__form-error--context-sm"]}`}
            >
              {editError}
            </p>
          ) : null}

          <div className={styles["admin-dashboard__edit-actions"]}>
            <button type="submit" className="button button--primary" disabled={savingEdit}>
              {savingEdit ? "Saving..." : "Save changes"}
            </button>
            <button
              type="button"
              className="button button--secondary"
              onClick={onCancelEdit}
              disabled={savingEdit}
            >
              Cancel
            </button>
          </div>
        </form>
      ) : null}
      <div className={styles["admin-dashboard__actions"]}>
        <button className="button button--primary" onClick={onServiceNext}>Service Next User</button>
        <button className="button button--secondary" onClick={onAddUser}>{`Add ${currentUserName || "TestUser"}`}</button>
        <button
          className="button button--secondary"
          onClick={onStartEdit}
          disabled={editing || deleting}
        >
          Edit details
        </button>
        {confirmingDelete ? (
          <div className={`${styles["admin-dashboard__confirm"]} ${styles["admin-dashboard__confirm--context-sm"]}`}>
            <p className={styles["admin-dashboard__confirm-text"]}>Deactivate this queue?</p>
            <div className={styles["admin-dashboard__confirm-actions"]}>
              <button className="button button--danger" onClick={onDeleteQueue} disabled={deleting}>
                {deleting ? "Deactivating..." : "Confirm"}
              </button>
              <button className="button button--secondary" onClick={onCancelDelete} disabled={deleting}>
                Cancel
              </button>
            </div>
          </div>
        ) : (
          <button className="button button--danger" onClick={onRequestDelete} disabled={deleting}>
            Deactivate Queue
          </button>
        )}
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
  const [priorityLevel, setPriorityLevel] = useState<PriorityLevel>("LOW");
  const [maxCapacity, setMaxCapacity] = useState("50");
  const [submittingQueue, setSubmittingQueue] = useState(false);
  const [updatingStatusId, setUpdatingStatusId] = useState<string | null>(null);
  const [statusError, setStatusError] = useState<string | null>(null);
  const [confirmingDeleteId, setConfirmingDeleteId] = useState<string | null>(null);
  const [deletingQueueId, setDeletingQueueId] = useState<string | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [editingQueueId, setEditingQueueId] = useState<string | null>(null);
  const [savingEdit, setSavingEdit] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);
  const [editName, setEditName] = useState("");
  const [editDescription, setEditDescription] = useState("");
  const [editDuration, setEditDuration] = useState("");
  const [editPriority, setEditPriority] = useState<PriorityLevel>("LOW");
  const [editCapacity, setEditCapacity] = useState("");
  const selectedQueue = queues.find((queue) => queue.queueId === selectedQueueId);
  // Creation needs an organization id. Until `/api/auth/me` exposes owned orgs,
  // the first loaded queue's org is the best available source and keeps us off
  // the old hard-coded "o0".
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

    if (submittingQueue) return;

    if (!orgId) {
      setCreateError("No organization is available to create a queue in yet.");
      return;
    }

    const duration = Number(expectedDuration);
    const capacity = Number(maxCapacity);

    if (
      !queueName.trim() ||
      !queueDescription.trim() ||
      !Number.isFinite(duration) ||
      duration < 1 ||
      !Number.isFinite(capacity) ||
      capacity < 1
    ) {
      setCreateError("Enter a name, description, duration, and capacity first.");
      return;
    }

    setCreateError(null);
    setSubmittingQueue(true);

    // The server generates queueId/serviceId and both timestamps. On success we
    // reload the list so every displayed id and org id still comes from the server.
    const result = await apiRequest<Queue>("/api/queues", "POST", {
      orgId,
      name: queueName.trim(),
      description: queueDescription.trim(),
      expectedDurationMinutes: duration,
      priorityLevel,
      maxCapacity: capacity,
    });

    setSubmittingQueue(false);

    if (!result.ok) {
      setCreateError(
        result.status === 403
          ? result.message ?? "You do not have permission to create queues in this organization."
          : result.status === 400
            ? result.message ?? "Check the queue details and try again."
            : result.message ?? "Could not create the queue.",
      );
      return;
    }

    await refreshQueues();

    setQueueName("");
    setQueueDescription("");
    setExpectedDuration("");
    setPriorityLevel("LOW");
    setMaxCapacity("50");
    setCreatingQueue(false);
  }

  function requestDeleteQueue(id: string) {
    setDeleteError(null);
    setConfirmingDeleteId(id);
  }

  function cancelDeleteQueue() {
    setConfirmingDeleteId(null);
    setDeleteError(null);
  }

  // Deactivation is a soft delete: the queue keeps its history but drops out of
  // `/api/queues` (which only lists active queues), so a successful response
  // removes the row and falls back to the empty state when nothing is left.
  async function deleteQueue(queue: AdminQueue) {
    if (deletingQueueId) return;

    setDeleteError(null);
    setDeletingQueueId(queue.queueId);

    const result = await apiRequest<unknown>(
      `/api/queues/${queue.queueId}`,
      "PATCH",
      { isActive: false },
    );

    if (!result.ok) {
      setDeleteError(
        result.status === 403
          ? result.message ?? `You do not have permission to deactivate "${queue.name}".`
          : result.status === 404
            ? result.message ?? `"${queue.name}" no longer exists. Refresh and try again.`
            : result.message ?? `Could not deactivate "${queue.name}". Try again.`,
      );
    } else {
      setQueues((currentQueues) =>
        currentQueues.filter((currentQueue) => currentQueue.queueId !== queue.queueId),
      );
      setConfirmingDeleteId(null);

      if (selectedQueueId === queue.queueId) {
        setSelectedQueueId(null);
      }
    }

    setDeletingQueueId(null);
  }

  function selectQueue(id: string | null) {
    setSelectedQueueId(id);
    setEditingQueueId(null);
    setEditError(null);
  }

  function startEditQueue(queue: AdminQueue) {
    if (savingEdit) return;

    setEditingQueueId(queue.queueId);
    setEditName(queue.name);
    setEditDescription(queue.description);
    setEditDuration(String(queue.expectedDurationMinutes));
    setEditPriority(queue.priorityLevel);
    setEditCapacity(String(queue.maxCapacity));
    setEditError(null);
  }

  function cancelEditQueue() {
    if (savingEdit) return;

    setEditingQueueId(null);
    setEditError(null);
  }

  // Editing reuses the create form's validation shape. The queue id stays a
  // server value; only the editable details are sent back.
  async function saveQueueEdit(
    e: React.FormEvent<HTMLFormElement>,
    queue: AdminQueue | undefined,
  ) {
    e.preventDefault();

    if (!queue || savingEdit) return;

    const duration = Number(editDuration);
    const capacity = Number(editCapacity);

    if (
      !editName.trim() ||
      !editDescription.trim() ||
      !Number.isFinite(duration) ||
      duration < 1 ||
      !Number.isFinite(capacity) ||
      capacity < 1
    ) {
      setEditError("Enter a name, description, duration, and capacity first.");
      return;
    }

    setEditError(null);
    setSavingEdit(true);

    const result = await apiRequest<Queue>(
      `/api/queues/${queue.queueId}`,
      "PATCH",
      {
        name: editName.trim(),
        description: editDescription.trim(),
        expectedDurationMinutes: duration,
        priorityLevel: editPriority,
        maxCapacity: capacity,
      },
    );

    setSavingEdit(false);

    if (!result.ok) {
      setEditError(
        result.status === 403
          ? result.message ?? `You do not have permission to edit "${queue.name}".`
          : result.status === 404
            ? result.message ?? `"${queue.name}" no longer exists. Refresh and try again.`
            : result.status === 400
              ? result.message ?? "Check the queue details and try again."
              : result.status === 409
                ? result.message ?? `"${queue.name}" changed on the server. Refresh and try again.`
                : result.message ?? `Could not save "${queue.name}". Try again.`,
      );
      return;
    }

    setQueues((currentQueues) =>
      currentQueues.map((currentQueue) =>
        currentQueue.queueId === queue.queueId
          ? {
              ...currentQueue,
              name: editName.trim(),
              description: editDescription.trim(),
              expectedDurationMinutes: duration,
              priorityLevel: editPriority,
              maxCapacity: capacity,
            }
          : currentQueue,
      ),
    );
    setEditingQueueId(null);
    await refreshQueues();
  }

  // Optimistically flip the queue, then roll back to the previous value if the
  // server rejects it. A successful change reloads the list so the row shows the
  // server's own state instead of trusting the optimistic copy.
  async function updateQueueStatus(queue: AdminQueue) {
    if (updatingStatusId) return;

    const isOpen = !queue.isOpen;
    setStatusError(null);
    setUpdatingStatusId(queue.queueId);
    setQueues((currentQueues) =>
      currentQueues.map((currentQueue) =>
        currentQueue.queueId === queue.queueId
          ? { ...currentQueue, isOpen }
          : currentQueue,
      ),
    );

    const result = await apiRequest<unknown>(
      `/api/queues/${queue.queueId}`,
      "PATCH",
      { isOpen },
    );

    if (!result.ok) {
      setQueues((currentQueues) =>
        currentQueues.map((currentQueue) =>
          currentQueue.queueId === queue.queueId
            ? { ...currentQueue, isOpen: queue.isOpen }
            : currentQueue,
        ),
      );
      setStatusError(
        result.status === 403
          ? result.message ?? `You do not have permission to update "${queue.name}".`
          : result.status === 409
            ? result.message ?? `"${queue.name}" changed on the server. Refresh and try again.`
            : result.message ?? `Could not update "${queue.name}". Try again.`,
      );
    } else {
      await refreshQueues();
    }

    setUpdatingStatusId(null);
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
        submittingQueue={submittingQueue}
        createError={createError}
        queueName={queueName}
        queueDescription={queueDescription}
        expectedDuration={expectedDuration}
        priorityLevel={priorityLevel}
        maxCapacity={maxCapacity}
        onSelectQueue={selectQueue}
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
        onPriorityChange={setPriorityLevel}
        onCapacityChange={setMaxCapacity}
      />
      {selectedQueue ? (
        <ManageQueue
          queue={selectedQueue}
          currentUserName={user?.name ?? ""}
          confirmingDelete={confirmingDeleteId === selectedQueue.queueId}
          deleting={deletingQueueId === selectedQueue.queueId}
          deleteError={deleteError}
          editing={editingQueueId === selectedQueue.queueId}
          savingEdit={savingEdit}
          editError={editError}
          editName={editName}
          editDescription={editDescription}
          editDuration={editDuration}
          editPriority={editPriority}
          editCapacity={editCapacity}
          onServiceNext={() => serviceNextUser(selectedQueue)}
          onAddUser={() => addUser(selectedQueue)}
          onRemoveUser={(removedUser) => removeUser(selectedQueue, removedUser)}
          onRequestDelete={() => requestDeleteQueue(selectedQueue.queueId)}
          onCancelDelete={cancelDeleteQueue}
          onDeleteQueue={() => deleteQueue(selectedQueue)}
          onStartEdit={() => startEditQueue(selectedQueue)}
          onCancelEdit={cancelEditQueue}
          onSaveEdit={(e) => saveQueueEdit(e, selectedQueue)}
          onEditNameChange={setEditName}
          onEditDescriptionChange={setEditDescription}
          onEditDurationChange={setEditDuration}
          onEditPriorityChange={setEditPriority}
          onEditCapacityChange={setEditCapacity}
        />
      ) : (
        <Panel
          queues={queues}
          updatingStatusId={updatingStatusId}
          statusError={statusError}
          confirmingDeleteId={confirmingDeleteId}
          deletingQueueId={deletingQueueId}
          deleteError={deleteError}
          onUpdateStatus={updateQueueStatus}
          onSelectQueue={selectQueue}
          onRequestDelete={requestDeleteQueue}
          onCancelDelete={cancelDeleteQueue}
          onDeleteQueue={deleteQueue}
        />
      )}
    </main>
  );
}
