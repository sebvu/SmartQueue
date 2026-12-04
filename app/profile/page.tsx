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
      <main className={styles.page}>
        <h1 className={styles.title}>Profile</h1>
        <p className={styles.subtitle}>Your account details.</p>

        <section className={styles.identity} aria-label="Account">
          <span className={styles.avatar} aria-hidden="true">
            {username === "N/A" ? "?" : initials(username)}
          </span>
          <div>
            <p className={styles.name}>{username}</p>
            <p className={styles.email}>{email}</p>
          </div>
        </section>

        <section className={styles.card} aria-labelledby="details-heading">
          <h2 id="details-heading" className={styles.sectionTitle}>
            Account details
          </h2>

          <dl className={styles.details}>
            <div className={styles.row}>
              <dt className={styles.label}>Username</dt>
              <dd className={styles.value}>{username}</dd>
            </div>
            <div className={styles.row}>
              <dt className={styles.label}>Email</dt>
              <dd className={styles.value}>{email}</dd>
            </div>
          </dl>
        </section>

        <section className={styles.danger} aria-labelledby="danger-heading">
          <div>
            <h2 id="danger-heading" className={styles.sectionTitle}>
              Session
            </h2>
            <p className={styles.dangerText}>
              Sign out of SmartQueue on this device.
            </p>
          </div>

          <button
            type="button"
            className={styles.logout}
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