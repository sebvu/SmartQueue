"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { apiRequest } from "@/app/lib/api";
import styles from "@/app/ui/profile/profile.module.css";

type ProfileStatus = "loading" | "ready" | "signed-out" | "error";

type ProfileResponse = {
  userId: string;
  fullName: string | null;
  email: string;
  phone: string | null;
  preferences: Record<string, unknown> | null;
};

export default function Page() {
  const [username, setUsername] = useState("N/A");
  const [email, setEmail] = useState("N/A");
  const [status, setStatus] = useState<ProfileStatus>("loading");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  const retry = useCallback(() => {
    setReloadKey((key) => key + 1);
  }, []);

  useEffect(() => {
    let cancelled = false;

    async function loadProfile() {
      setStatus("loading");
      setErrorMessage(null);

      const result = await apiRequest<ProfileResponse>("/api/me/profile", "GET");

      if (cancelled) return;

      // A 401 means the session expired, which is different from a real
      // failure and should not leave stale account details on screen.
      if (result.status === 401) {
        setStatus("signed-out");
        return;
      }

      if (!result.ok || !result.data) {
        setErrorMessage(
          result.message ?? "Could not load your profile. Please try again."
        );
        setStatus("error");
        return;
      }

      setUsername(result.data.fullName || "Not set");
      setEmail(result.data.email);
      setStatus("ready");
    }

    void loadProfile();

    return () => {
      cancelled = true;
    };
  }, [reloadKey]);

  return (
    <main className={`page ${styles.profile}`}>
      <header className="page__header">
        <h1
          className={`page__title ${styles["profile__title"]} ${styles["profile__title--context-xl"]}`}
        >
          Profile Page (unstyled)
        </h1>
      </header>

      {status === "error" && (
        <div className={styles["profile__error-banner"]} role="alert">
          <p
            className={`${styles["profile__error-text"]} ${styles["profile__error-text--context-sm"]}`}
          >
            {errorMessage ?? "Your profile could not be loaded."}
          </p>
          <button
            type="button"
            className="button button--secondary"
            onClick={retry}
          >
            Try again
          </button>
        </div>
      )}

      {status === "loading" ? (
        <section className="card" aria-busy="true">
          <div
            className={styles["profile__skeleton"]}
            role="status"
            aria-live="polite"
          >
            <span
              className={`${styles["profile__skeleton-line"]} ${styles["profile__skeleton-line--short"]}`}
              aria-hidden="true"
            />
            <span
              className={styles["profile__skeleton-line"]}
              aria-hidden="true"
            />
            <span
              className={`${styles["profile__skeleton-line"]} ${styles["profile__skeleton-line--wide"]}`}
              aria-hidden="true"
            />
            <span className={styles["profile__sr-only"]}>
              Loading your profile...
            </span>
          </div>
        </section>
      ) : status === "signed-out" ? (
        <section className={`empty-state ${styles["profile__empty"]}`}>
          <h2
            className={`${styles["profile__empty-title"]} ${styles["profile__empty-title--context-md"]}`}
          >
            You&apos;re signed out
          </h2>
          <p
            className={`${styles["profile__empty-text"]} ${styles["profile__empty-text--context-sm"]}`}
          >
            Sign in to see your account details.
          </p>
          <Link
            href="/registration"
            className={`button button--primary ${styles["profile__empty-link"]}`}
          >
            Sign in
          </Link>
        </section>
      ) : status === "error" ? (
        <section className={`empty-state ${styles["profile__empty"]}`}>
          <h2
            className={`${styles["profile__empty-title"]} ${styles["profile__empty-title--context-md"]}`}
          >
            Couldn&apos;t load your profile
          </h2>
          <p
            className={`${styles["profile__empty-text"]} ${styles["profile__empty-text--context-sm"]}`}
          >
            Your details reappear once the connection is back.
          </p>
        </section>
      ) : (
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
      )}
    </main>
  );
}
