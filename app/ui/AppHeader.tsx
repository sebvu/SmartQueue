"use client";

import type { Ref } from "react";
import { useSession } from "@/app/lib/SessionContext";
import Brand from "./Brand";
import NotificationBell from "./NotificationBell";
import ThemeToggle from "./ThemeToggle";
import UserAvatar from "./UserAvatar";
import styles from "./app-header/app-header.module.css";

type AppHeaderProps = {
  navOpen: boolean;
  onToggleNav: () => void;
  toggleRef?: Ref<HTMLButtonElement>;
  hideBrand?: boolean;
};

export default function AppHeader({
  navOpen,
  onToggleNav,
  toggleRef,
  hideBrand = false,
}: AppHeaderProps) {
  const { lastFailed, isRefreshing, refresh } = useSession();

  return (
    <header className={styles["app-header"]}>
      <button
        ref={toggleRef}
        type="button"
        className={styles["app-header__toggle"]}
        onClick={onToggleNav}
        aria-label={navOpen ? "Hide navigation" : "Show navigation"}
        aria-expanded={navOpen}
        aria-controls="app-sidebar"
      >
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path
            d="M4 6h16M4 12h16M4 18h16"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
          />
        </svg>
      </button>

      <div
        className={`${styles["app-header__brand"]} ${
          hideBrand ? styles["app-header__brand--hidden"] : ""
        }`}
      >
        <Brand compact />
      </div>

      <div className={styles["app-header__actions"]}>
        {lastFailed && (
          <button
            type="button"
            className={styles["app-header__retry"]}
            aria-label="Retry loading your data"
            onClick={() => {
              if (!isRefreshing) void refresh();
            }}
            aria-disabled={isRefreshing}
            aria-busy={isRefreshing}
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path
                d="M20 11a8 8 0 1 0-2.3 5.7M20 4v7h-7"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </button>
        )}
        <NotificationBell />
        <ThemeToggle />
        <UserAvatar />
      </div>
    </header>
  );
}
