"use client";

import { useEffect, useState } from "react";
import styles from "@/app/ui/profile/profile.module.css";

export default function Page() {
  const [username, setUsername] = useState("N/A");
  const [email, setEmail] = useState("N/A");

  useEffect(() => {
    let cancelled = false;

    async function loadProfile() {
      try {
        const response = await fetch("/api/me/profile", {
          method: "GET",
          credentials: "include",
        });

        if (!response.ok) {
          throw new Error("API call for get profile failed");
        }

        const data = (await response.json()).data;

        if (cancelled) return;

        setUsername(data.fullName);
        setEmail(data.email);
      } catch (err) {
        if (!cancelled) {
          console.error(err);
        }
      }
    }

    loadProfile();

    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <main className={`page ${styles.profile}`}>
      <header className="page__header">
        <h1
          className={`page__title ${styles["profile__title"]} ${styles["profile__title--context-xl"]}`}
        >
          Profile Page (unstyled)
        </h1>
      </header>

      <section className="card" aria-labelledby="profile-details-heading">
        <h2
          id="profile-details-heading"
          className={`${styles["profile__heading"]} ${styles["profile__heading--context-md"]}`}
        >
          Account details
        </h2>

        <dl className={styles["profile__details"]}>
          <div className={styles["profile__row"]}>
            <dt className={styles["profile__label"]}>Username</dt>
            <dd
              className={`${styles["profile__value"]} ${styles["profile__value--context-sm"]}`}
            >
              {username}
            </dd>
          </div>
          <div className={styles["profile__row"]}>
            <dt className={styles["profile__label"]}>Email</dt>
            <dd
              className={`${styles["profile__value"]} ${styles["profile__value--context-sm"]}`}
            >
              {email}
            </dd>
          </div>
        </dl>
      </section>
    </main>
  );
}
