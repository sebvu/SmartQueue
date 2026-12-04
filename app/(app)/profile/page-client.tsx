"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { apiSend } from "@/app/lib/api";
import { useSession } from "@/app/lib/SessionContext";
import styles from "@/app/ui/profile/profile.module.css";

function initials(name: string): string {
  return name
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
}

export default function Page() {
  const router = useRouter();
  const { session } = useSession();
  const [loggingOut, setLoggingOut] = useState(false);
  const [logoutFailed, setLogoutFailed] = useState(false);

  const { fullName, email, phone, preferences } = session.profile;
  const preferenceRows = Object.entries(preferences ?? {});

  async function handleLogout() {
    setLoggingOut(true);
    setLogoutFailed(false);

    const ok = await apiSend("/api/auth/logout", "POST");
    if (!ok) {
      setLoggingOut(false);
      setLogoutFailed(true);
      return;
    }

    router.push("/home");
  }

  return (
    <div className={styles["profile"]}>
      <h1 className={styles["profile__title"]}>Profile</h1>
      <p className={styles["profile__subtitle"]}>Your account details.</p>

      <section className={styles["profile__identity"]} aria-label="Account">
        <span className={styles["profile__avatar"]} aria-hidden="true">
          {fullName ? initials(fullName) : "?"}
        </span>
        <div>
          <p className={styles["profile__name"]}>{fullName}</p>
          <p className={styles["profile__email"]}>{email}</p>
        </div>
      </section>

      <section className={styles["profile__card"]} aria-labelledby="details-heading">
        <h2 id="details-heading" className={styles["profile__section-title"]}>
          Account details
        </h2>

        <dl className={styles["profile__details"]}>
          <div className={styles["profile__row"]}>
            <dt className={styles["profile__label"]}>Username</dt>
            <dd className={styles["profile__value"]}>{fullName}</dd>
          </div>
          <div className={styles["profile__row"]}>
            <dt className={styles["profile__label"]}>Email</dt>
            <dd className={styles["profile__value"]}>{email}</dd>
          </div>
          <div className={styles["profile__row"]}>
            <dt className={styles["profile__label"]}>Phone</dt>
            <dd className={styles["profile__value"]}>{phone ?? "Not set"}</dd>
          </div>
          {preferenceRows.length === 0 ? (
            <div className={styles["profile__row"]}>
              <dt className={styles["profile__label"]}>Preferences</dt>
              <dd className={styles["profile__value"]}>Not set</dd>
            </div>
          ) : (
            preferenceRows.map(([key, value]) => (
              <div key={key} className={styles["profile__row"]}>
                <dt className={styles["profile__label"]}>{key}</dt>
                <dd className={styles["profile__value"]}>{JSON.stringify(value)}</dd>
              </div>
            ))
          )}
        </dl>
      </section>

      <section className={styles["profile__danger"]} aria-labelledby="danger-heading">
        <div>
          <h2 id="danger-heading" className={styles["profile__section-title"]}>
            Session
          </h2>
          <p className={styles["profile__danger-text"]}>
            Sign out of SmartQueue on this device.
          </p>
        </div>

        <div className={styles["profile__logout-area"]}>
          <button
            type="button"
            className={styles["profile__logout"]}
            onClick={handleLogout}
            disabled={loggingOut}
          >
            {loggingOut ? "Signing out..." : "Log out"}
          </button>

          {logoutFailed && (
            <p className={styles["profile__logout-error"]} role="alert">
              Could not sign out. Try again.
            </p>
          )}
        </div>
      </section>
    </div>
  );
}
