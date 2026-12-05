"use client";

import { useState } from "react";
import { apiRequest } from "@/app/lib/api";
import type { CustomRole } from "@/app/lib/server/types";
import styles from "./queue-tools/queue-tools.module.css";

// Manage a queue's priority roles (Manage queue view). A role is a kind of person, like
// "Has Appointment", with a weight: a higher weight is served sooner. People with the same
// weight keep their place by who joined first. Staff give roles to people in the waiting list.

type Props = { queueId: string; roles: CustomRole[]; onChanged: () => void | Promise<void> };

export default function PriorityRoles({ queueId, roles, onChanged }: Props) {
  const [name, setName] = useState("");
  const [weight, setWeight] = useState("5");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const base = `/api/queues/${encodeURIComponent(queueId)}/roles`;

  async function run(request: Promise<{ ok: boolean; message: string | null }>, done?: () => void) {
    setBusy(true);
    setMessage(null);
    const result = await request;
    if (!result.ok) setMessage(result.message ?? "Something went wrong.");
    else done?.();
    await onChanged();
    setBusy(false);
  }

  function add(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    run(apiRequest(base, "POST", { name, priorityWeight: Number(weight) }), () => {
      setName("");
      setWeight("5");
    });
  }

  function changeWeight(role: CustomRole, value: string) {
    const n = Number(value);
    if (!Number.isInteger(n) || n === role.priorityWeight) return;
    run(apiRequest(`${base}/${role.roleId}`, "PATCH", { priorityWeight: n }));
  }

  return (
    <section className={styles["queue-tools__section"]} aria-label="Priority roles">
      <h3 className={styles["queue-tools__title"]}>Priority roles</h3>
      <p className={styles["queue-tools__hint"]}>
        Give people in the waiting list a role to move them up. Higher weight is served sooner (0 to 100).
      </p>

      {roles.length === 0 ? (
        <p className={styles["queue-tools__hint"]}>No roles yet. Everyone is served in the order they joined.</p>
      ) : (
        <ul className={styles["queue-tools__list"]}>
          {roles.map((role) => (
            <li key={role.roleId} className={`${styles["queue-tools__item"]} ${styles["queue-tools__item--row"]}`}>
              <span className={styles["queue-tools__role-name"]}>{role.name}</span>
              <div className={styles["queue-tools__actions"]}>
                <label className={styles["queue-tools__inline"]}>
                  Weight
                  <input
                    className={`${styles["queue-tools__input"]} ${styles["queue-tools__input--small"]}`}
                    type="number"
                    min={0}
                    max={100}
                    defaultValue={role.priorityWeight}
                    disabled={busy}
                    onBlur={(e) => changeWeight(role, e.target.value)}
                    aria-label={`Weight for ${role.name}`}
                  />
                </label>
                <button
                  type="button"
                  className={styles["queue-tools__danger"]}
                  disabled={busy}
                  onClick={() => run(apiRequest(`${base}/${role.roleId}`, "DELETE"))}
                >
                  Delete role
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}

      <form className={styles["queue-tools__row"]} onSubmit={add}>
        <label className={styles["queue-tools__field"]}>
          <span className={styles["queue-tools__label"]}>New role name</span>
          <input
            className={styles["queue-tools__input"]}
            value={name}
            maxLength={100}
            placeholder="Has Appointment"
            onChange={(e) => setName(e.target.value)}
            required
          />
        </label>
        <label className={`${styles["queue-tools__field"]} ${styles["queue-tools__field--small"]}`}>
          <span className={styles["queue-tools__label"]}>Weight</span>
          <input
            className={styles["queue-tools__input"]}
            type="number"
            min={0}
            max={100}
            value={weight}
            onChange={(e) => setWeight(e.target.value)}
            required
          />
        </label>
        <button type="submit" className={styles["queue-tools__primary"]} disabled={busy}>
          Add role
        </button>
      </form>

      {message && (
        <p role="alert" className={styles["queue-tools__error"]}>
          {message}
        </p>
      )}
    </section>
  );
}
