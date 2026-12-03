"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import NotificationBell from "@/app/ui/NotificationBell";
import { useSession } from "@/app/ui/SessionProvider";
import styles from "@/app/ui/user-header/user-header.module.css";

const LINKS = [
  { href: "/user-dashboard", label: "Dashboard" },
  { href: "/history", label: "History" },
];

function initialsFor(name: string): string {
  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part.charAt(0).toUpperCase())
    .join("");

  return initials || "?";
}

export default function UserHeader() {
  const pathname = usePathname();
  const router = useRouter();
  const { user, role, logout } = useSession();
  const [accountOpen, setAccountOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const accountRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const [lastPathname, setLastPathname] = useState(pathname);

  const roleLabel = role === "ADMIN" ? "Administrator" : "Member";

  // Close the menu when navigation happens outside the menu's own links.
  if (pathname !== lastPathname) {
    setLastPathname(pathname);
    setAccountOpen(false);
  }

  useEffect(() => {
    if (!accountOpen) return;

    function handlePointerDown(event: PointerEvent) {
      if (
        accountRef.current &&
        !accountRef.current.contains(event.target as Node)
      ) {
        setAccountOpen(false);
      }
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setAccountOpen(false);
        triggerRef.current?.focus();
      }
    }

    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [accountOpen]);

  async function handleLogout() {
    setLoggingOut(true);
    // The session store clears the user, which remounts the queue and
    // notification providers through SessionBoundary.
    await logout();
    router.replace("/registration");
  }

  return (
    <header className={styles["user-header"]}>
      <div className={styles["user-header__inner"]}>
        <Link
          href="/user-dashboard"
          className={`${styles["user-header__brand"]} ${styles["user-header__brand--context-md"]}`}
        >
          SmartQueue
        </Link>
        <nav className={styles["user-header__nav"]} aria-label="Main">
          {LINKS.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              className={`${styles["user-header__link"]} ${styles["user-header__link--context-sm"]}`}
              aria-current={pathname === link.href ? "page" : undefined}
            >
              {link.label}
            </Link>
          ))}
        </nav>
        <div className={styles["user-header__bell"]}>
          <NotificationBell />
        </div>
        {user && (
          <div className={styles["user-header__account"]} ref={accountRef}>
            <button
              ref={triggerRef}
              type="button"
              className={styles["user-header__trigger"]}
              onClick={() => setAccountOpen((open) => !open)}
              aria-haspopup="menu"
              aria-expanded={accountOpen}
              aria-controls="account-menu"
            >
              <span
                className={styles["user-header__avatar"]}
                aria-hidden="true"
              >
                {initialsFor(user.name)}
              </span>
              <span className={styles["user-header__identity"]}>
                <span
                  className={`${styles["user-header__name"]} ${styles["user-header__name--context-sm"]}`}
                  title={user.name}
                >
                  {user.name}
                </span>
                <span
                  className={`${styles["user-header__role"]} ${styles["user-header__role--context-xxs"]}`}
                >
                  {roleLabel}
                </span>
              </span>
              <svg
                className={`${styles["user-header__chevron"]} ${
                  accountOpen ? styles["user-header__chevron--open"] : ""
                }`}
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="m6 9 6 6 6-6" />
              </svg>
            </button>
            {accountOpen && (
              <div
                id="account-menu"
                className={styles["user-header__menu"]}
                role="menu"
                aria-label="Account menu"
              >
                <Link
                  href="/profile"
                  className={`${styles["user-header__menu-item"]} ${styles["user-header__menu-item--context-sm"]}`}
                  role="menuitem"
                  onClick={() => setAccountOpen(false)}
                >
                  Profile
                </Link>
                <Link
                  href="/settings"
                  className={`${styles["user-header__menu-item"]} ${styles["user-header__menu-item--context-sm"]}`}
                  role="menuitem"
                  onClick={() => setAccountOpen(false)}
                >
                  Settings
                </Link>
                <span
                  className={styles["user-header__menu-separator"]}
                  role="separator"
                />
                <button
                  type="button"
                  className={`${styles["user-header__menu-item"]} ${styles["user-header__menu-item--danger"]} ${styles["user-header__menu-item--context-sm"]}`}
                  role="menuitem"
                  onClick={handleLogout}
                  disabled={loggingOut}
                >
                  {loggingOut ? "Logging out…" : "Log out"}
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </header>
  );
}
