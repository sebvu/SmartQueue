"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import NotificationBell from "@/app/ui/NotificationBell";
import styles from "@/app/ui/user-header/user-header.module.css";

const LINKS = [
  { href: "/user-dashboard", label: "Dashboard" },
  { href: "/history", label: "History" },
];

export default function UserHeader() {
  const pathname = usePathname();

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
      </div>
    </header>
  );
}
