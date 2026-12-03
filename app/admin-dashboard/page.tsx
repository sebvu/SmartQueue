"use client";

import styles from "@/app/ui/admin-dashboard/admin-dashboard.module.css";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useSession } from "@/app/ui/SessionProvider";
import { apiRequest, type ApiResult } from "../lib/api";
import type { ApiQueueListItem } from "../lib/apiMappers";
import type { PriorityLevel, PublicUser, Queue, QueueEntry } from "../lib/server/types";

// Someone in the line, as returned by the admin entries endpoint. Position is
// 1-based among WAITING entries; it is null for the person being served.
type QueueUser = Pick<PublicUser, "userId" | "name"> & {
  entryId: string;
  position: number | null;
};

type AdminQueue = Queue & {
  queueLength: number;
};

type QueueLine = {
  users: QueueUser[];
  currentUser: QueueUser | null;
  loading: boolean;
  error: string | null;
  forbidden: boolean;
};

// `GET /api/queues/:queueId/entries` is specified as "full line with positions,
// plus SERVING person". The endpoint does not exist yet, so the parser accepts
// either a `{ entries, serving }` object or a flat entry array (with SERVING
// included) and always splits the serving person out of the waiting list.
type ApiAdminEntry = {
  entry: Pick<QueueEntry, "entryId" | "userId" | "status">;
  user: Pick<PublicUser, "userId" | "name"> | null;
  position: number | null;
};

type ApiAdminEntries = {
  entries: ApiAdminEntry[];
  serving: ApiAdminEntry | null;
};

function toQueueUser(item: ApiAdminEntry): QueueUser {
  return {
    entryId: item.entry.entryId,
    userId: item.user?.userId ?? item.entry.userId,
    name: item.user?.name ?? "Unknown user",
    position: item.position,
  };
}

function normalizeLine(data: ApiAdminEntries | ApiAdminEntry[]): QueueLine {
  const entries = Array.isArray(data) ? data : data.entries;
  const serving = Array.isArray(data)
    ? (entries.find((item) => item.entry.status === "SERVING") ?? null)
    : (data.serving ?? null);
  const waiting = Array.isArray(data)
    ? entries.filter((item) => item.entry.status !== "SERVING")
    : entries;

  return {
    users: waiting.map(toQueueUser),
    currentUser: serving ? toQueueUser(serving) : null,
    loading: false,
    error: null,
    forbidden: false,
  };
}

// The READ-ONLY `apiRequest` helper has no DELETE verb yet, so removal uses this
// local variant with the same result shape (`status`/`message` for the banner).
async function deleteRequest(path: string): Promise<ApiResult<unknown>> {
  try {
    const res = await fetch(path, {
      method: "DELETE",
      credentials: "same-origin",
    });
    const json = (await res.json().catch(() => ({}))) as {
      data?: unknown;
      error?: { message?: string };
    };
    return {
      ok: res.ok,
      status: res.status,
      data: json.data ?? null,
      message: json.error?.message ?? null,
    };
  } catch {
    return { ok: false, status: 0, data: null, message: "Could not reach the server." };
  }
}

// `/api/queues` returns the full queue plus live length/estimate/full stats.
type ApiAdminQueueListItem = ApiQueueListItem &
  Pick<Queue, "serviceId" | "orgId" | "isActive" | "maxCapacity" | "createdAt">;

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
  };
}

type QueueListProps = {
  queues: AdminQueue[];
  loading: boolean;
  error: string | null;
  creatingQueue: boolean;
  submittingQueue: boolean;
  createError: string | null;
  orgOptions: string[];
  hasOrganization: boolean;
  selectedOrgId: string | null;
  queueName: string;
  queueDescription: string;
  expectedDuration: string;
  priorityLevel: PriorityLevel;
  maxCapacity: string;
  onSelectQueue: (id: string | null) => void;
  onCreateQueue: (e: React.FormEvent<HTMLFormElement>) => void;
  onCancelCreate: () => void;
  onStartCreate: () => void;
  onRetryQueues: () => void;
  onOrgChange: (value: string) => void;
  onNameChange: (value: string) => void;
  onDescriptionChange: (value: string) => void;
  onDurationChange: (value: string) => void;
  onPriorityChange: (value: PriorityLevel) => void;
  onCapacityChange: (value: string) => void;
};

function QueueList({
  queues,
  loading,
  error,
  creatingQueue,
  submittingQueue,
  createError,
  orgOptions,
  hasOrganization,
  selectedOrgId,
  queueName,
  queueDescription,
  expectedDuration,
  priorityLevel,
  maxCapacity,
  onSelectQueue,
  onCreateQueue,
  onCancelCreate,
  onStartCreate,
  onRetryQueues,
  onOrgChange,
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
          {!hasOrganization ? (
            <p
              className={`${styles["admin-dashboard__form-hint"]} ${styles["admin-dashboard__form-hint--context-sm"]}`}
              role="status"
            >
              No organization with active queues is linked to this account yet. You can fill in the details, but
              creating the queue needs an organization first.
            </p>
          ) : null}
          {orgOptions.length > 1 ? (
            <div className="form-field">
              <label className="form-field__label" htmlFor="admin-queue-org">
                Organization
              </label>
              <select
                id="admin-queue-org"
                className="form-field__input"
                value={selectedOrgId ?? ""}
                onChange={(e) => onOrgChange(e.target.value)}
                required
              >
                <option value="" disabled>
                  Choose an organization
                </option>
                {orgOptions.map((id) => (
                  <option key={id} value={id}>
                    {id}
                  </option>
                ))}
              </select>
            </div>
          ) : null}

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
      {error ? (
        <div
          className={`${styles["admin-dashboard__list-error"]} ${styles["admin-dashboard__list-error--context-sm"]}`}
          role="alert"
        >
          <p className={styles["admin-dashboard__list-message"]}>{error}</p>
          <button type="button" className="button button--secondary" onClick={onRetryQueues}>
            Try again
          </button>
        </div>
      ) : loading ? (
        <p
          className={`${styles["admin-dashboard__list-message"]} ${styles["admin-dashboard__list-message--context-sm"]}`}
          role="status"
          aria-live="polite"
        >
          Loading queues…
        </p>
      ) : queues.length === 0 ? (
        <p
          className={`${styles["admin-dashboard__list-message"]} ${styles["admin-dashboard__list-message--context-sm"]}`}
        >
          {hasOrganization
            ? "No manageable queues yet. Create one to get started."
            : "No organization or manageable queue yet. Create an organization, then add a queue."}
        </p>
      ) : (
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
      )}
    </aside>
  );
}

type PanelProps = {
  queues: AdminQueue[];
  loading: boolean;
  error: string | null;
  hasOrganization: boolean;
  updatingStatusId: string | null;
  statusError: string | null;
  confirmingDeleteId: string | null;
  deletingQueueId: string | null;
  deleteError: string | null;
  onRetryQueues: () => void;
  onUpdateStatus: (queue: AdminQueue) => void;
  onSelectQueue: (id: string) => void;
  onRequestDelete: (id: string) => void;
  onCancelDelete: () => void;
  onDeleteQueue: (queue: AdminQueue) => void;
  onStartCreate: () => void;
};

function Panel({
  queues,
  loading,
  error,
  hasOrganization,
  updatingStatusId,
  statusError,
  confirmingDeleteId,
  deletingQueueId,
  deleteError,
  onRetryQueues,
  onUpdateStatus,
  onSelectQueue,
  onRequestDelete,
  onCancelDelete,
  onDeleteQueue,
  onStartCreate,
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
      {error ? (
        <div
          className={`${styles["admin-dashboard__list-error"]} ${styles["admin-dashboard__list-error--context-sm"]}`}
          role="alert"
        >
          <p className={styles["admin-dashboard__list-message"]}>{error}</p>
          <button type="button" className="button button--secondary" onClick={onRetryQueues}>
            Try again
          </button>
        </div>
      ) : loading ? (
        <p
          className={`${styles["admin-dashboard__list-message"]} ${styles["admin-dashboard__list-message--context-sm"]}`}
          role="status"
          aria-live="polite"
        >
          Loading queues…
        </p>
      ) : queues.length === 0 ? (
        hasOrganization ? (
          <section className={`empty-state ${styles["admin-dashboard__empty"]}`} role="status" aria-live="polite">
            <h2 className={`${styles["admin-dashboard__empty-title"]} ${styles["admin-dashboard__empty-title--context-lg"]}`}>
              No manageable queues
            </h2>
            <p className={`${styles["admin-dashboard__empty-text"]} ${styles["admin-dashboard__empty-text--context-sm"]}`}>
              Deactivated queues stop accepting visitors and are hidden from this list. Create a new queue to keep
              managing a line.
            </p>
            <button type="button" className="button button--primary" onClick={onStartCreate}>
              Create a queue
            </button>
          </section>
        ) : (
          <section className={`empty-state ${styles["admin-dashboard__empty"]}`} role="status" aria-live="polite">
            <h2 className={`${styles["admin-dashboard__empty-title"]} ${styles["admin-dashboard__empty-title--context-lg"]}`}>
              No manageable queues yet
            </h2>
            <p className={`${styles["admin-dashboard__empty-text"]} ${styles["admin-dashboard__empty-text--context-sm"]}`}>
              Every queue belongs to an organization, and none is linked to this account yet. To get started:
            </p>
            <ol className={`${styles["admin-dashboard__empty-steps"]} ${styles["admin-dashboard__empty-text--context-sm"]}`}>
              <li>Create an organization and become its owner.</li>
              <li>Link a queue to that organization from this page.</li>
              <li>Invite visitors, or share the queue as a booth admin.</li>
            </ol>
            <p className={`${styles["admin-dashboard__empty-text"]} ${styles["admin-dashboard__empty-text--context-sm"]}`}>
              Already administer an organization? It may simply have no active queues, so create one from the queue
              list.
            </p>
            <button type="button" className="button button--primary" onClick={onStartCreate}>
              Start creating a queue
            </button>
          </section>
        )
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
                    disabled={isDeleting || isUpdating}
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
                          disabled={isDeleting || isUpdating}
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
                      disabled={isDeleting || isUpdating}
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
  users: QueueUser[];
  currentUser: QueueUser | null;
  entriesLoading: boolean;
  entriesError: string | null;
  entriesForbidden: boolean;
  currentUserName: string;
  confirmingDelete: boolean;
  deleting: boolean;
  updatingStatus: boolean;
  deleteError: string | null;
  editing: boolean;
  savingEdit: boolean;
  editError: string | null;
  serving: boolean;
  serveError: string | null;
  addingUser: boolean;
  addUserError: string | null;
  removingEntryId: string | null;
  removeError: string | null;
  editName: string;
  editDescription: string;
  editDuration: string;
  editPriority: PriorityLevel;
  editCapacity: string;
  onServiceNext: () => void;
  onAddUser: () => void;
  onRemoveUser: (user: QueueUser) => void;
  onRetryEntries: () => void;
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
  users,
  currentUser,
  entriesLoading,
  entriesError,
  entriesForbidden,
  currentUserName,
  confirmingDelete,
  deleting,
  updatingStatus,
  deleteError,
  editing,
  savingEdit,
  editError,
  serving,
  serveError,
  addingUser,
  addUserError,
  removingEntryId,
  removeError,
  editName,
  editDescription,
  editDuration,
  editPriority,
  editCapacity,
  onServiceNext,
  onAddUser,
  onRemoveUser,
  onRetryEntries,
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
        <p>{"Current User: " + (entriesLoading ? "Loading…" : entriesForbidden ? "Unavailable" : (currentUser?.name ?? "None"))}</p>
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
        <button
          className="button button--primary"
          onClick={onServiceNext}
          disabled={
            serving || addingUser || Boolean(removingEntryId) || deleting || savingEdit || editing
          }
        >
          {serving ? "Serving..." : "Service Next User"}
        </button>
        <button
          className="button button--secondary"
          onClick={onAddUser}
          disabled={
            addingUser || serving || Boolean(removingEntryId) || deleting || savingEdit || editing
          }
        >
          {addingUser ? "Adding..." : `Add ${currentUserName || "TestUser"}`}
        </button>
        <button
          className="button button--secondary"
          onClick={onStartEdit}
          disabled={editing || deleting || serving || addingUser || Boolean(removingEntryId)}
        >
          Edit details
        </button>
        {confirmingDelete ? (
          <div className={`${styles["admin-dashboard__confirm"]} ${styles["admin-dashboard__confirm--context-sm"]}`}>
            <p className={styles["admin-dashboard__confirm-text"]}>Deactivate this queue?</p>
            <div className={styles["admin-dashboard__confirm-actions"]}>
              <button
                className="button button--danger"
                onClick={onDeleteQueue}
                disabled={deleting || updatingStatus || serving || addingUser || Boolean(removingEntryId)}
              >
                {deleting ? "Deactivating..." : "Confirm"}
              </button>
              <button className="button button--secondary" onClick={onCancelDelete} disabled={deleting}>
                Cancel
              </button>
            </div>
          </div>
        ) : (
          <button
            className="button button--danger"
            onClick={onRequestDelete}
            disabled={deleting || updatingStatus || serving || addingUser || Boolean(removingEntryId)}
          >
            Deactivate Queue
          </button>
        )}
      </div>
      {addUserError ? (
        <p
          role="alert"
          className={`${styles["admin-dashboard__status-error"]} ${styles["admin-dashboard__status-error--context-sm"]}`}
        >
          {addUserError}
        </p>
      ) : null}
      {serveError ? (
        <p
          role="alert"
          className={`${styles["admin-dashboard__status-error"]} ${styles["admin-dashboard__status-error--context-sm"]}`}
        >
          {serveError}
        </p>
      ) : null}
      {removeError ? (
        <p
          role="alert"
          className={`${styles["admin-dashboard__status-error"]} ${styles["admin-dashboard__status-error--context-sm"]}`}
        >
          {removeError}
        </p>
      ) : null}
      <section
        className={styles["admin-dashboard__line"]}
        aria-live="polite"
        aria-busy={entriesLoading}
      >
        {entriesForbidden ? (
          <div
            className={`${styles["admin-dashboard__line-forbidden"]} ${styles["admin-dashboard__line-forbidden--context-sm"]}`}
            role="status"
            aria-live="polite"
          >
            <p className={styles["admin-dashboard__line-message"]}>
              {entriesError ?? "You do not have permission to view this queue."}
            </p>
            <button type="button" className="button button--secondary" onClick={onRetryEntries}>
              Try again
            </button>
          </div>
        ) : null}
        {entriesError && !entriesForbidden ? (
          <div className={`${styles["admin-dashboard__line-error"]} ${styles["admin-dashboard__line-error--context-sm"]}`} role="alert">
            <p className={styles["admin-dashboard__line-message"]}>{entriesError}</p>
            <button type="button" className="button button--secondary" onClick={onRetryEntries}>
              Try again
            </button>
          </div>
        ) : null}
        {entriesLoading && users.length === 0 ? (
          <p className={`${styles["admin-dashboard__line-message"]} ${styles["admin-dashboard__line-message--context-sm"]}`} role="status">
            Loading waiting list…
          </p>
        ) : null}
        {!entriesLoading && !entriesError && users.length === 0 ? (
          <p className={`${styles["admin-dashboard__line-message"]} ${styles["admin-dashboard__line-message--context-sm"]}`}>
            No one is waiting in this queue.
          </p>
        ) : null}
        {users.length > 0 ? (
          <ul className={styles["admin-dashboard__users-list"]}>
            {users.map((queueUser, index) => (
              <li
                key={queueUser.entryId}
                className={`${styles["admin-dashboard__user"]} ${styles["admin-dashboard__user--context-sm"]}`}
              >
                <span className={styles["admin-dashboard__user-position"]}>
                  {"#" + (queueUser.position ?? index + 1)}
                </span>
                <span>{queueUser.name}</span>
                <button
                  className="button button--danger"
                  onClick={() => onRemoveUser(queueUser)}
                  disabled={
                    Boolean(removingEntryId) || serving || addingUser || savingEdit || deleting
                  }
                >
                  {removingEntryId === queueUser.entryId ? "Removing..." : "Remove"}
                </button>
              </li>
            ))}
          </ul>
        ) : null}
      </section>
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
  const [queuesLoading, setQueuesLoading] = useState(true);
  const [queuesError, setQueuesError] = useState<string | null>(null);
  const [lines, setLines] = useState<Record<string, QueueLine>>({});
  const entriesRequestRef = useRef(0);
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
  const [servingQueueId, setServingQueueId] = useState<string | null>(null);
  const [serveError, setServeError] = useState<string | null>(null);
  const [addingQueueId, setAddingQueueId] = useState<string | null>(null);
  const [addUserError, setAddUserError] = useState<string | null>(null);
  const [removingEntryId, setRemovingEntryId] = useState<string | null>(null);
  const [removeError, setRemoveError] = useState<string | null>(null);
  const [editName, setEditName] = useState("");
  const [editDescription, setEditDescription] = useState("");
  const [editDuration, setEditDuration] = useState("");
  const [editPriority, setEditPriority] = useState<PriorityLevel>("LOW");
  const [editCapacity, setEditCapacity] = useState("");
  const [selectedOrgId, setSelectedOrgId] = useState<string | null>(null);
  const selectedQueue = queues.find((queue) => queue.queueId === selectedQueueId);
  const selectedLine = selectedQueueId ? lines[selectedQueueId] : undefined;
  // Creation needs an organization id, and `/api/auth/me` does not expose owned
  // orgs yet, so the distinct orgs behind the loaded queues are the available
  // choices. A single org is preselected; with several the owner must pick one.
  const orgOptions = Array.from(new Set(queues.map((queue) => queue.orgId)));
  const orgId =
    orgOptions.length === 1 ? orgOptions[0] : orgOptions.includes(selectedOrgId ?? "") ? selectedOrgId : null;
  const hasOrganization = orgOptions.length > 0;

  function queueListError(result: { status: number; message: string | null }): string {
    if (result.status === 403) {
      return result.message ?? "You do not have permission to view these queues.";
    }
    if (result.status === 401) {
      return result.message ?? "Your session expired. Sign in again to manage queues.";
    }
    return result.message ?? "Could not load queues. Try again.";
  }

  useEffect(() => {
    // Ordinary users can still open this route directly, so skip the queue
    // fetch until the session confirms an administrator.
    if (loading || !isAdmin) return;

    let cancelled = false;

    apiRequest<ApiAdminQueueListItem[]>("/api/queues", "GET").then((result) => {
      if (cancelled) return;

      setQueuesLoading(false);

      if (!result.ok) {
        setQueuesError(queueListError(result));
        return;
      }

      setQueues(result.data?.map(toAdminQueue) ?? []);
    });

    return () => {
      cancelled = true;
    };
  }, [isAdmin, loading]);

  async function loadQueues(showLoading = true) {
    if (showLoading) setQueuesLoading(true);
    setQueuesError(null);

    const result = await apiRequest<ApiAdminQueueListItem[]>("/api/queues", "GET");

    if (showLoading) setQueuesLoading(false);

    if (!result.ok) {
      setQueuesError(queueListError(result));
      return;
    }

    setQueues(result.data?.map(toAdminQueue) ?? []);
  }

  async function refreshQueues() {
    // A background refresh keeps the current list visible instead of swapping
    // it for the loading state.
    await loadQueues(false);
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
      setCreateError(
        orgOptions.length > 1
          ? "Choose an organization to create the queue in."
          : "No organization is available to create a queue in yet.",
      );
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
    if (
      deletingQueueId ||
      updatingStatusId === queue.queueId ||
      addingQueueId ||
      removingEntryId ||
      servingQueueId ||
      savingEdit
    ) {
      return;
    }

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

  // Loads one queue's live line. The endpoint is READ-ONLY and not implemented
  // yet, so a 404/405 still leaves the manage view usable and shows the
  // server's message with a retry instead of silently rendering an empty list.
  async function loadEntries(queueId: string) {
    const requestId = ++entriesRequestRef.current;

    setLines((currentLines) => ({
      ...currentLines,
      [queueId]: {
        users: currentLines[queueId]?.users ?? [],
        currentUser: currentLines[queueId]?.currentUser ?? null,
        loading: true,
        error: null,
        forbidden: false,
      },
    }));

    const result = await apiRequest<ApiAdminEntries | ApiAdminEntry[]>(
      `/api/queues/${queueId}/entries`,
      "GET",
    );

    if (requestId !== entriesRequestRef.current) return;

    if (!result.ok || !result.data) {
      setLines((currentLines) => ({
        ...currentLines,
        [queueId]: {
          users: currentLines[queueId]?.users ?? [],
          currentUser: currentLines[queueId]?.currentUser ?? null,
          loading: false,
          error:
            result.status === 403
              ? result.message ?? "You do not have permission to view this queue."
              : result.status === 404 || result.status === 405
                ? result.message ?? "The waiting list endpoint is not available yet."
                : result.message ?? "Could not load the waiting list.",
          forbidden: result.status === 403,
        },
      }));
      return;
    }

    setLines((currentLines) => ({
      ...currentLines,
      [queueId]: normalizeLine(result.data as ApiAdminEntries | ApiAdminEntry[]),
    }));
  }

  function selectQueue(id: string | null) {
    setSelectedQueueId(id);
    setEditingQueueId(null);
    setEditError(null);
    setServeError(null);
    setAddUserError(null);
    setRemoveError(null);

    if (id) void loadEntries(id);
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
    if (
      updatingStatusId ||
      deletingQueueId ||
      addingQueueId ||
      removingEntryId ||
      servingQueueId ||
      savingEdit
    ) {
      return;
    }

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
    if (
      !queue ||
      addingQueueId ||
      servingQueueId ||
      removingEntryId ||
      deletingQueueId ||
      savingEdit
    ) {
      return;
    }

    setAddUserError(null);
    setAddingQueueId(queue.queueId);

    // The session-backed join endpoint resolves the caller from the cookie, so
    // only the queue id is needed here. Its response carries the real account id.
    const result = await apiRequest<{ entry?: { entryId?: string; userId?: string } }>(
      `/api/queues/${queue.queueId}/join`,
      "POST",
    );

    if (!result.ok || !result.data) {
      setAddUserError(
        result.status === 401
          ? result.message ?? "Your session expired. Sign in again to add yourself."
          : result.status === 404
            ? result.message ?? `"${queue.name}" no longer exists. Refresh and try again.`
            : result.status === 405
              ? result.message ?? "The join endpoint is not available yet."
              : result.status === 409
                ? result.message ?? `You cannot join "${queue.name}" right now.`
                : result.message ?? `Could not add yourself to "${queue.name}". Try again.`,
      );
      setAddingQueueId(null);
      return;
    }

    const joinedUserId = result.data.entry?.userId ?? user?.userId;

    if (!joinedUserId) {
      setAddUserError(`Could not read your account from the join response for "${queue.name}".`);
      setAddingQueueId(null);
      return;
    }

    const nextUser: QueueUser = {
      entryId: result.data.entry?.entryId ?? joinedUserId,
      userId: joinedUserId,
      name: user?.name ?? "TestUser",
      position: null,
    };
    setLines((currentLines) => {
      const line = currentLines[queue.queueId];
      const users = [...(line?.users ?? []), nextUser];
      return {
        ...currentLines,
        [queue.queueId]: {
          users: users.map((queueUser, index) => ({ ...queueUser, position: index + 1 })),
          currentUser: line?.currentUser ?? null,
          loading: false,
          error: null,
          forbidden: false,
        },
      };
    });
    setQueues((currentQueues) =>
      currentQueues.map((currentQueue) =>
        currentQueue.queueId === queue.queueId
          ? {
              ...currentQueue,
              queueLength: currentQueue.queueLength + 1,
            }
          : currentQueue,
      ),
    );

    setAddingQueueId(null);

    // Reconcile the local row with server ordering/positions. A missing
    // endpoint leaves the optimistic row in place behind the error banner.
    await loadEntries(queue.queueId);
  }

  // Removal is the only line mutation with its own endpoint. The row is removed
  // optimistically (so positions close up immediately) and restored with the old
  // queue length if the server rejects it. On success the line and list reload
  // so positions/length come back from the server instead of the optimistic copy.
  async function removeUser(queue: AdminQueue | undefined, removedUser: QueueUser) {
    if (
      !queue ||
      removingEntryId ||
      servingQueueId ||
      addingQueueId ||
      deletingQueueId ||
      savingEdit
    ) {
      return;
    }

    const previousUsers = lines[queue.queueId]?.users ?? [];
    const previousLength = queue.queueLength;

    setRemoveError(null);
    setRemovingEntryId(removedUser.entryId);

    setLines((currentLines) => {
      const line = currentLines[queue.queueId];
      if (!line) return currentLines;

      const users = line.users.filter(
        (queueUser) => queueUser.entryId !== removedUser.entryId,
      );

      return {
        ...currentLines,
        [queue.queueId]: {
          ...line,
          users: users.map((queueUser, index) => ({ ...queueUser, position: index + 1 })),
        },
      };
    });
    setQueues((currentQueues) =>
      currentQueues.map((currentQueue) =>
        currentQueue.queueId === queue.queueId
          ? {
              ...currentQueue,
              queueLength: Math.max(0, currentQueue.queueLength - 1),
            }
          : currentQueue,
      ),
    );

    const result = await deleteRequest(
      `/api/queues/${queue.queueId}/entries/${removedUser.entryId}`,
    );

    if (!result.ok) {
      setLines((currentLines) => {
        const line = currentLines[queue.queueId];
        if (!line) return currentLines;

        return {
          ...currentLines,
          [queue.queueId]: { ...line, users: previousUsers },
        };
      });
      setQueues((currentQueues) =>
        currentQueues.map((currentQueue) =>
          currentQueue.queueId === queue.queueId
            ? { ...currentQueue, queueLength: previousLength }
            : currentQueue,
        ),
      );
      setRemoveError(
        result.status === 403
          ? result.message ?? `You do not have permission to remove "${removedUser.name}".`
          : result.status === 404 || result.status === 405
            ? result.message ?? "The remove endpoint is not available yet."
            : result.status === 409
              ? result.message ?? `"${removedUser.name}" changed on the server. Refresh and try again.`
              : result.message ?? `Could not remove "${removedUser.name}" from "${queue.name}". Try again.`,
      );
    } else {
      // The entries endpoint may still be missing, so a failed reload is left to
      // its own error state instead of surfacing twice.
      await loadEntries(queue.queueId);
      await refreshQueues();
    }

    setRemovingEntryId(null);
  }

  // The session-backed serve-next endpoint advances the server-side line from
  // the queue id instead of the legacy `serveUser` body. The handler is still
  // READ-ONLY/missing, so a 404/405 leaves a retryable message while the
  // current line stays on screen.
  async function serviceNextUser(queue: AdminQueue | undefined) {
    if (
      !queue ||
      servingQueueId ||
      addingQueueId ||
      removingEntryId ||
      deletingQueueId ||
      savingEdit
    ) {
      return;
    }

    setServeError(null);
    setServingQueueId(queue.queueId);

    const result = await apiRequest<unknown>(
      `/api/queues/${queue.queueId}/serve-next`,
      "POST",
    );

    if (!result.ok) {
      setServeError(
        result.status === 400
          ? result.message ?? "No user is waiting to be served."
          : result.status === 403
            ? result.message ?? `You do not have permission to serve "${queue.name}".`
            : result.status === 404 || result.status === 405
              ? result.message ?? "The serve-next endpoint is not available yet."
              : result.status === 409
                ? result.message ?? `"${queue.name}" changed on the server. Refresh and try again.`
                : result.message ?? `Could not serve the next user in "${queue.name}". Try again.`,
      );
    } else {
      // Reload the line for the new serving person/positions, and the queue list
      // for the reduced length. The entries endpoint may still be missing, so a
      // failed reload is left to its own error state instead of surfacing twice.
      await loadEntries(queue.queueId);
      await refreshQueues();
    }

    setServingQueueId(null);
  }

  return (
    // must always return a root!
    <main className={`page ${styles["admin-dashboard"]}`}>
      <QueueList
        queues={queues}
        loading={queuesLoading}
        error={queuesError}
        creatingQueue={creatingQueue}
        submittingQueue={submittingQueue}
        createError={createError}
        orgOptions={orgOptions}
        hasOrganization={hasOrganization}
        selectedOrgId={orgId}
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
        onRetryQueues={() => void loadQueues()}
        onOrgChange={setSelectedOrgId}
        onNameChange={setQueueName}
        onDescriptionChange={setQueueDescription}
        onDurationChange={setExpectedDuration}
        onPriorityChange={setPriorityLevel}
        onCapacityChange={setMaxCapacity}
      />
      {selectedQueue ? (
        <ManageQueue
          queue={selectedQueue}
          users={selectedLine?.users ?? []}
          currentUser={selectedLine?.currentUser ?? null}
          entriesLoading={selectedLine?.loading ?? true}
          entriesError={selectedLine?.error ?? null}
          entriesForbidden={selectedLine?.forbidden ?? false}
          currentUserName={user?.name ?? ""}
          confirmingDelete={confirmingDeleteId === selectedQueue.queueId}
          deleting={deletingQueueId === selectedQueue.queueId}
          updatingStatus={updatingStatusId === selectedQueue.queueId}
          deleteError={deleteError}
          editing={editingQueueId === selectedQueue.queueId}
          savingEdit={savingEdit}
          editError={editError}
          serving={servingQueueId === selectedQueue.queueId}
          serveError={serveError}
          addingUser={addingQueueId === selectedQueue.queueId}
          addUserError={addUserError}
          removingEntryId={removingEntryId}
          removeError={removeError}
          editName={editName}
          editDescription={editDescription}
          editDuration={editDuration}
          editPriority={editPriority}
          editCapacity={editCapacity}
          onServiceNext={() => serviceNextUser(selectedQueue)}
          onAddUser={() => addUser(selectedQueue)}
          onRemoveUser={(removedUser) => removeUser(selectedQueue, removedUser)}
          onRetryEntries={() => loadEntries(selectedQueue.queueId)}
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
          loading={queuesLoading}
          error={queuesError}
          hasOrganization={hasOrganization}
          updatingStatusId={updatingStatusId}
          statusError={statusError}
          confirmingDeleteId={confirmingDeleteId}
          deletingQueueId={deletingQueueId}
          deleteError={deleteError}
          onRetryQueues={() => void loadQueues()}
          onUpdateStatus={updateQueueStatus}
          onSelectQueue={selectQueue}
          onRequestDelete={requestDeleteQueue}
          onCancelDelete={cancelDeleteQueue}
          onDeleteQueue={deleteQueue}
          onStartCreate={() => {
            setCreatingQueue(true);
            setCreateError(null);
          }}
        />
      )}
    </main>
  );
}
