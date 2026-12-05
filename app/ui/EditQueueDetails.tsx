"use client";

import { useState } from "react";
import type { Queue } from "@/app/lib/server/types";
import styles from "./queue-tools/queue-tools.module.css";

// Owner-only form in the Manage queue view: change a queue's name, description,
// expected service duration, capacity and priority level. Uses PATCH /api/editQueue.

type Props = { queue: Queue; onSaved: () => void | Promise<void> };

const PRIORITIES: Queue["priorityLevel"][] = ["LOW", "MEDIUM", "HIGH"];

export default function EditQueueDetails({ queue, onSaved }: Props) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState(queue.name);
  const [description, setDescription] = useState(queue.description);
  const [duration, setDuration] = useState(String(queue.expectedDurationMinutes));
  const [capacity, setCapacity] = useState(String(queue.maxCapacity));
  const [priority, setPriority] = useState(queue.priorityLevel);
  const [requiresApproval, setRequiresApproval] = useState(!!queue.requiresApproval);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  function start() {
    setName(queue.name);
    setDescription(queue.description);
    setDuration(String(queue.expectedDurationMinutes));
    setCapacity(String(queue.maxCapacity));
    setPriority(queue.priorityLevel);
    setRequiresApproval(!!queue.requiresApproval);
    setMessage(null);
    setOpen(true);
  }

  async function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setMessage(null);
    const response = await fetch("/api/editQueue", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        queueId: queue.queueId,
        name: name.trim(),
        description: description.trim(),
        expectedDurationMinutes: Number(duration),
        maxCapacity: Number(capacity),
        priorityLevel: priority,
        requiresApproval,
      }),
    }).catch(() => null);
    if (response?.ok) {
      await onSaved();
      setOpen(false);
    } else {
      const result = await response?.json().catch(() => null);
      setMessage(result?.error ?? "Could not save the changes.");
    }
    setSaving(false);
  }

  if (!open) {
    return (
      <button type="button" className={styles["queue-tools__quiet"]} onClick={start}>
        Edit details
      </button>
    );
  }

  return (
    <form className={styles["queue-tools__form"]} onSubmit={save} aria-label="Edit queue details">
      <label className={styles["queue-tools__field"]}>
        <span className={styles["queue-tools__label"]}>Service name</span>
        <input className={styles["queue-tools__input"]} value={name} onChange={(e) => setName(e.target.value)} maxLength={100} required />
      </label>
      <label className={styles["queue-tools__field"]}>
        <span className={styles["queue-tools__label"]}>Description</span>
        <textarea className={styles["queue-tools__input"]} value={description} onChange={(e) => setDescription(e.target.value)} rows={2} />
      </label>
      <div className={styles["queue-tools__row"]}>
        <label className={styles["queue-tools__field"]}>
          <span className={styles["queue-tools__label"]}>Expected duration (min)</span>
          <input className={styles["queue-tools__input"]} type="number" min={1} value={duration} onChange={(e) => setDuration(e.target.value)} required />
        </label>
        <label className={styles["queue-tools__field"]}>
          <span className={styles["queue-tools__label"]}>Capacity</span>
          <input className={styles["queue-tools__input"]} type="number" min={1} value={capacity} onChange={(e) => setCapacity(e.target.value)} required />
        </label>
        <label className={styles["queue-tools__field"]}>
          <span className={styles["queue-tools__label"]}>Priority level</span>
          <select className={styles["queue-tools__input"]} value={priority} onChange={(e) => setPriority(e.target.value as Queue["priorityLevel"])}>
            {PRIORITIES.map((p) => (
              <option key={p} value={p}>
                {p.charAt(0) + p.slice(1).toLowerCase()}
              </option>
            ))}
          </select>
        </label>
      </div>
      <label className={styles["queue-tools__check"]}>
        <input type="checkbox" checked={requiresApproval} onChange={(e) => setRequiresApproval(e.target.checked)} />
        People must be approved by staff before they get a place in line
      </label>
      <div className={styles["queue-tools__actions"]}>
        <button type="submit" className={styles["queue-tools__primary"]} disabled={saving}>
          {saving ? "Saving..." : "Save changes"}
        </button>
        <button type="button" className={styles["queue-tools__quiet"]} onClick={() => setOpen(false)} disabled={saving}>
          Cancel
        </button>
      </div>
      {message && (
        <p role="alert" className={styles["queue-tools__error"]}>
          {message}
        </p>
      )}
    </form>
  );
}
