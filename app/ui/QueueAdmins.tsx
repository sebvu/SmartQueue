"use client";

import { useCallback, useEffect, useState } from "react";
import { apiRequest } from "@/app/lib/api";
import styles from "./queue-admins/queue-admins.module.css";

// Owner-only panel in the Manage queue view: who helps run this queue and what each may do.
// The list request answers 403 for anyone who is not the owner, and then nothing is shown.

type QueueAdmin = {
  userId: string;
  name: string;
  email: string;
  canServeEntries: boolean;
  canRemoveEntries: boolean;
  canApproveEntries: boolean;
  canAssignRoles: boolean;
  canCreateRoles: boolean;
};

type Permission = "canServeEntries" | "canRemoveEntries" | "canApproveEntries" | "canAssignRoles" | "canCreateRoles";

const PERMISSIONS: { key: Permission; label: string }[] = [
  { key: "canServeEntries", label: "Can serve people" },
  { key: "canRemoveEntries", label: "Can remove people" },
  { key: "canApproveEntries", label: "Can approve people" },
  { key: "canAssignRoles", label: "Can set priorities" },
  { key: "canCreateRoles", label: "Can manage priority roles" },
];

const NEW_ADMIN_DEFAULTS: Record<Permission, boolean> = {
  canServeEntries: true,
  canRemoveEntries: true,
  canApproveEntries: true,
  canAssignRoles: true,
  canCreateRoles: false,
};

export default function QueueAdmins({ queueId }: { queueId: string }) {
  const [admins, setAdmins] = useState<QueueAdmin[] | null>(null);
  const [email, setEmail] = useState("");
  const [newPermissions, setNewPermissions] = useState(NEW_ADMIN_DEFAULTS);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const base = `/api/queues/${encodeURIComponent(queueId)}/admins`;

  const load = useCallback(async () => {
    const result = await apiRequest<QueueAdmin[]>(base, "GET");
    setAdmins(result.ok && result.data ? result.data : null);
  }, [base]);

  useEffect(() => {
    let cancelled = false;
    apiRequest<QueueAdmin[]>(base, "GET").then((result) => {
      if (!cancelled) setAdmins(result.ok && result.data ? result.data : null);
    });
    return () => {
      cancelled = true;
    };
  }, [base]);

  if (admins === null) return null; // not the owner, or still loading

  async function run(request: Promise<{ ok: boolean; message: string | null }>, done?: () => void) {
    setBusy(true);
    setMessage(null);
    const result = await request;
    if (!result.ok) setMessage(result.message ?? "Something went wrong.");
    else done?.();
    await load();
    setBusy(false);
  }

  function addAdmin(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    run(apiRequest(base, "POST", { email, ...newPermissions }), () => {
      setEmail("");
      setNewPermissions(NEW_ADMIN_DEFAULTS);
    });
  }

  return (
    <section className={styles["queue-admins"]} aria-label="Queue admins">
      <h3 className={styles["queue-admins__title"]}>Admins for this queue</h3>
      <p className={styles["queue-admins__hint"]}>
        Choose what each admin may do here. As the owner, you can always do everything.
      </p>

      {admins.length === 0 ? (
        <p className={styles["queue-admins__empty"]}>No admins yet.</p>
      ) : (
        <ul className={styles["queue-admins__list"]}>
          {admins.map((admin) => (
            <li key={admin.userId} className={styles["queue-admins__item"]}>
              <div className={styles["queue-admins__person"]}>
                <span className={styles["queue-admins__name"]}>{admin.name}</span>
                <span className={styles["queue-admins__email"]}>{admin.email}</span>
              </div>
              <div className={styles["queue-admins__controls"]}>
                {PERMISSIONS.map(({ key, label }) => (
                  <label key={key} className={styles["queue-admins__toggle"]}>
                    <input
                      type="checkbox"
                      checked={admin[key]}
                      disabled={busy}
                      onChange={(e) => {
                        const value = e.target.checked;
                        // Show the change at once; the reload after the request puts it back if the server refuses.
                        const linked =
                          key === "canCreateRoles" && value
                            ? { canAssignRoles: true }
                            : key === "canAssignRoles" && !value
                              ? { canCreateRoles: false }
                              : {};
                        setAdmins((list) => list && list.map((a) => (a.userId === admin.userId ? { ...a, [key]: value, ...linked } : a)));
                        run(apiRequest(`${base}/${admin.userId}`, "PATCH", { [key]: value }));
                      }}
                    />
                    {label}
                  </label>
                ))}
                <button
                  type="button"
                  className={styles["queue-admins__remove"]}
                  disabled={busy}
                  onClick={() => run(apiRequest(`${base}/${admin.userId}`, "DELETE"))}
                >
                  Remove admin
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}

      <form className={styles["queue-admins__form"]} onSubmit={addAdmin}>
        <label className={styles["queue-admins__field"]}>
          <span className={styles["queue-admins__label"]}>Add an admin by email</span>
          <input
            className={styles["queue-admins__input"]}
            type="email"
            required
            value={email}
            placeholder="name@example.com"
            onChange={(e) => setEmail(e.target.value)}
          />
        </label>
        <div className={styles["queue-admins__controls"]}>
          {PERMISSIONS.map(({ key, label }) => (
            <label key={key} className={styles["queue-admins__toggle"]}>
              <input
                type="checkbox"
                checked={newPermissions[key]}
                onChange={(e) => setNewPermissions({ ...newPermissions, [key]: e.target.checked })}
              />
              {label}
            </label>
          ))}
          <button type="submit" className={styles["queue-admins__add"]} disabled={busy}>
            Add admin
          </button>
        </div>
      </form>

      {message && (
        <p role="alert" className={styles["queue-admins__error"]}>
          {message}
        </p>
      )}
    </section>
  );
}
