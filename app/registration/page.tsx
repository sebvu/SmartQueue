"use client";

import { useState } from "react";
import Link from "next/link";
import Login from "@/app/ui/registration/login";
import Register from "@/app/ui/registration/register";
import { useSession } from "@/app/ui/SessionProvider";
import styles from "@/app/ui/registration/registration.module.css";

export default function RegistrationPage() {
  // Toggle between 'login' and 'register'
  const [mode, setMode] = useState<"login" | "register">("login");
  const [loggingOut, setLoggingOut] = useState(false);
  const { user, loading, logout } = useSession();

  // Changing the key below remounts the active form, so field values, touched
  // flags, and any local/server errors from a failed submit never leak across
  // modes.
  const toggleMode = () => {
    setMode((prev) => (prev === "login" ? "register" : "login"));
    setLoggingOut(false);
  };

  async function handleLogout() {
    setLoggingOut(true);
    await logout();
    // Start the anonymous flow from a clean login form instead of whatever
    // mode was selected before signing in.
    setMode("login");
    setLoggingOut(false);
  }

  if (loading) return null;

  if (user) {
    return (
      <main className={styles["registration__page"]}>
        <div className={styles["registration__card"]}>
          <h1
            className={`${styles["registration__title"]} ${styles["registration__title--context-xl"]}`}
          >
            You&apos;re already signed in
          </h1>
          <p
            className={`${styles["registration__signed-in-copy"]} ${styles["registration__signed-in-copy--context-sm"]}`}
          >
            Signed in as <strong>{user.name}</strong> ({user.email}).
          </p>
          <Link
            href="/user-dashboard"
            className={`button button--primary ${styles["registration__submit"]}`}
          >
            Continue to dashboard
          </Link>
          <p
            className={`${styles["registration__toggle"]} ${styles["registration__toggle--context-sm"]}`}
          >
            Not you?
            <button
              type="button"
              onClick={handleLogout}
              className={styles["registration__toggle-link"]}
              disabled={loggingOut}
            >
              {loggingOut ? "Logging out…" : "Log out and use another account"}
            </button>
          </p>
        </div>
      </main>
    );
  }

  return (
    <main className={styles["registration__page"]}>
      {mode === "login" ? (
        <Login key="login" onToggleMode={toggleMode} />
      ) : (
        <Register key="register" onToggleMode={toggleMode} />
      )}
    </main>
  );
}
