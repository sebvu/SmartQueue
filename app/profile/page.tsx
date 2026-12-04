"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import AppShell from "@/app/ui/AppShell";
import { apiSend } from "@/app/lib/api";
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
  const [username, setUsername] = useState("N/A");
  const [email, setEmail] = useState("N/A");
  const [loggingOut, setLoggingOut] = useState(false);

  // set username and email to display
  (async () => {
    try {
      const response = await fetch("api/me/profile", {
        method: "GET",
        credentials: "include",
      });

      if (!response.ok) {
        throw new Error("API call for get profile failed");
      }

      const data = (await response.json()).data;

      setUsername(data.fullName);
      setEmail(data.email);
    } catch (err) {
      console.error(err);
    }
  })();

  async function handleLogout() {
    setLoggingOut(true);
    await apiSend("/api/auth/logout", "POST");
    router.push("/home");
  }

  return (
    <AppShell>
      <main className={styles["profile"]}>
        <h1 className={styles["profile__title"]}>Profile</h1>
        <p className={styles["profile__subtitle"]}>Your account details.</p>

        <section className={styles["profile__identity"]} aria-label="Account">
          <span className={styles["profile__avatar"]} aria-hidden="true">
            {username === "N/A" ? "?" : initials(username)}
          </span>
          <div>
            <p className={styles["profile__name"]}>{username}</p>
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
              <dd className={styles["profile__value"]}>{username}</dd>
            </div>
            <div className={styles["profile__row"]}>
              <dt className={styles["profile__label"]}>Email</dt>
              <dd className={styles["profile__value"]}>{email}</dd>
            </div>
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

          <button
            type="button"
            className={styles["profile__logout"]}
            onClick={handleLogout}
            disabled={loggingOut}
          >
            {loggingOut ? "Signing out..." : "Log out"}
          </button>
        </section>
      </main>
    </AppShell>
  );
}