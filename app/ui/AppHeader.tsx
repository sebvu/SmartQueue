"use client";

import type { Ref } from "react";
import Brand from "./Brand";
import NotificationBell from "./NotificationBell";
import ThemeToggle from "./ThemeToggle";
import UserAvatar from "./UserAvatar";
import styles from "./app-header/app-header.module.css";

type AppHeaderProps = {
  navOpen: boolean;
  onToggleNav: () => void;
  toggleRef?: Ref<HTMLButtonElement>;
};

export default function AppHeader({
  navOpen,
  onToggleNav,
  toggleRef,
}: AppHeaderProps) {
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

      <div className={styles["app-header__brand"]}>
        <Brand compact />
      </div>

      <div className={styles["app-header__actions"]}>
        <NotificationBell />
        <ThemeToggle />
        <UserAvatar />
      </div>
    </header>
  );
}