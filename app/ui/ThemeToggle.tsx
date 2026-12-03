"use client";

import { useSyncExternalStore } from "react";
import styles from "./theme-toggle/theme-toggle.module.css";

const listeners = new Set<() => void>();

function emitThemeChange() {
  listeners.forEach((listener) => listener());
}

function getThemeSnapshot() {
  return (
    typeof document !== "undefined" &&
    document.documentElement.dataset.theme === "dark"
  );
}

function getServerThemeSnapshot() {
  return false;
}

function applyTheme(isDark: boolean) {
  if (isDark) {
    document.documentElement.dataset.theme = "dark";
  } else {
    document.documentElement.removeAttribute("data-theme");
  }
  emitThemeChange();
}

function subscribe(listener: () => void) {
  listeners.add(listener);

  const media = window.matchMedia("(prefers-color-scheme: dark)");
  const handleSystemChange = () => {
    let storedTheme: string | null = null;
    try {
      storedTheme = localStorage.getItem("theme");
    } catch {
      /* Storage can be unavailable; fall back to the system theme. */
    }

    if (storedTheme) {
      listener();
    } else {
      applyTheme(media.matches);
    }
  };

  media.addEventListener("change", handleSystemChange);

  return () => {
    listeners.delete(listener);
    media.removeEventListener("change", handleSystemChange);
  };
}

export default function ThemeToggle() {
  const isDark = useSyncExternalStore(
    subscribe,
    getThemeSnapshot,
    getServerThemeSnapshot
  );

  const toggleTheme = () => {
    const nextIsDark = !isDark;
    applyTheme(nextIsDark);

    try {
      localStorage.setItem("theme", nextIsDark ? "dark" : "light");
    } catch {
      /* Storage can be unavailable; the theme still applies. */
    }
  };

  return (
    <button
      type="button"
      className={`${styles["theme-toggle"]} ${styles["theme-toggle--context-md"]}`}
      onClick={toggleTheme}
      aria-label={isDark ? "Switch to light theme" : "Switch to dark theme"}
      aria-pressed={isDark}
    >
      <span className={styles["theme-toggle__icon"]} aria-hidden="true">
        {isDark ? (
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <circle cx="12" cy="12" r="4" />
            <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
          </svg>
        ) : (
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z" />
          </svg>
        )}
      </span>
      <span className={styles["theme-toggle__label"]}>Theme</span>
    </button>
  );
}