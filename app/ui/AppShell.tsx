"use client";

import { useEffect, useState, type ReactNode } from "react";
import { usePathname, useRouter } from "next/navigation";
import Sidebar from "@/app/ui/Sidebar";
import UserHeader from "@/app/ui/UserHeader";
import { useSession } from "@/app/ui/SessionProvider";
import styles from "@/app/ui/app-shell/app-shell.module.css";

const PUBLIC_ROUTES = ["/", "/home", "/registration"];
const AUTHENTICATED_HOME = "/user-dashboard";
const SIDEBAR_STORAGE_KEY = "smartqueue:sidebar-open";

function readSidebarPreference() {
  if (typeof window === "undefined") return true;

  try {
    const stored = window.localStorage.getItem(SIDEBAR_STORAGE_KEY);
    return stored === null ? true : stored === "true";
  } catch {
    return true;
  }
}

function SessionGuard() {
  return (
    <div
      className={styles["app-shell__guard"]}
      role="status"
      aria-live="polite"
      aria-busy="true"
    >
      <div className={styles["app-shell__guard-card"]}>
        <span className={styles["app-shell__guard-spinner"]} aria-hidden="true" />
        <p
          className={`${styles["app-shell__guard-copy"]} ${styles["app-shell__guard-copy--context-md"]}`}
        >
          Loading your session…
        </p>
        <div className={styles["app-shell__guard-bars"]} aria-hidden="true">
          <span className={styles["app-shell__guard-bar"]} />
          <span
            className={`${styles["app-shell__guard-bar"]} ${styles["app-shell__guard-bar--short"]}`}
          />
          <span
            className={`${styles["app-shell__guard-bar"]} ${styles["app-shell__guard-bar--shorter"]}`}
          />
        </div>
      </div>
    </div>
  );
}

export default function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { user, loading } = useSession();
  const isPublic = PUBLIC_ROUTES.includes(pathname);
  // Registration renders its own "already signed in" shortcut instead of
  // redirecting, so it stays mounted once the session resolves.
  const isRegistration = pathname === "/registration";
  const [sidebarOpen, setSidebarOpen] = useState(readSidebarPreference);
  // Keep the skeleton up while the session resolves and while a visitor is
  // being redirected, so public and protected content never flashes.
  const isGuarding =
    loading || (isPublic ? !isRegistration && Boolean(user) : !user);

  useEffect(() => {
    try {
      window.localStorage.setItem(SIDEBAR_STORAGE_KEY, String(sidebarOpen));
    } catch {
      // Persistence is best-effort when storage is unavailable (private mode).
    }
  }, [sidebarOpen]);

  useEffect(() => {
    if (loading) return;
    if (!isPublic && !user) {
      router.replace("/registration");
    } else if (isPublic && user && !isRegistration) {
      router.replace(AUTHENTICATED_HOME);
    }
  }, [isPublic, isRegistration, loading, user, router]);

  if (isGuarding) {
    return <SessionGuard />;
  }

  if (isPublic) {
    return (
      <div className={`${styles["app-shell"]} ${styles["app-shell--public"]}`}>
        <div className={styles["app-shell__content"]}>{children}</div>
      </div>
    );
  }

  return (
    <div
      className={`${styles["app-shell"]} ${
        sidebarOpen ? "" : styles["app-shell--sidebar-closed"]
      }`}
    >
      <div className={styles["app-shell__sidebar"]}>
        <Sidebar open={sidebarOpen} onClose={() => setSidebarOpen(false)} />
      </div>
      {!sidebarOpen && (
        <button
          type="button"
          className={styles["app-shell__open-sidebar"]}
          onClick={() => setSidebarOpen(true)}
          aria-label="Open sidebar"
          aria-controls="app-sidebar"
          aria-expanded={false}
        >
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="m9 18 6-6-6-6" />
          </svg>
        </button>
      )}
      <div className={styles["app-shell__header"]}>
        <UserHeader />
      </div>
      <div className={styles["app-shell__main"]}>{children}</div>
    </div>
  );
}