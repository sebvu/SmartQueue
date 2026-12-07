"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import Brand from "./Brand";
import styles from "./sidebar/sidebar.module.css";

const PRIMARY_LINKS = [
  {
    href: "/user-dashboard",
    label: "Dashboard",
    path: "M3 3h8v10H3Zm0 12h8v6H3Zm10 0h8V11h-8Zm0-12v6h8V3Z",
  },
  {
    href: "/join-queue",
    label: "Join queue",
    path: "M12 5.5a3.5 3.5 0 1 1-3.5 3.5A3.5 3.5 0 0 1 12 5.5M5 8a3 3 0 1 0 0 6 3 3 0 0 0 0-6m14 0a3 3 0 1 0 0 6 3 3 0 0 0 0-6M5.5 18.25C5.5 16.18 8.41 14.5 12 14.5s6.5 1.68 6.5 3.75V20h-13Z",
  },
  {
    href: "/queue-status",
    label: "Queue status",
    path: "M12 2a10 10 0 1 0 10 10A10 10 0 0 0 12 2Zm1 15h-2v-2h2Zm0-4h-2V7h2Z",
  },
];

const SECONDARY_LINKS = [
  {
    href: "/queue-assistant",
    label: "Queue assistant",
    shortcut: "Ctrl+J",
    path: "M3 3h18v14H9l-6 4V3Zm4 5v2h10V8H7Zm0 4v2h7v-2H7Z",
  },
  {
    href: "/history",
    label: "History",
    path: "M12 2a10 10 0 1 0 10 10A10 10 0 0 0 12 2Zm1 10.6 4 2.4-1 1.6-5-3V6h2Z",
  },
  {
    href: "/notifications",
    label: "Notifications",
    path: "M12 2a6 6 0 0 0-6 6c0 5.5-2 7.5-3 8.5V18h18v-1.5c-1-1-3-3-3-8.5a6 6 0 0 0-6-6Zm-2 18a2 2 0 0 0 4 0Z",
  },
  {
    href: "/profile",
    label: "Profile",
    path: "M12 12a5 5 0 1 0-5-5 5 5 0 0 0 5 5Zm0 2c-4 0-8 2-8 5v1h16v-1c0-3-4-5-8-5Z",
  },
];

// Visible to every signed-in person: admin shows your organizations and the queues you own.
const ADMIN_LINK = {
  href: "/admin-dashboard",
  label: "Admin",
  path: "M4 4h7v7H4Zm9 0h7v7h-7ZM4 13h7v7H4Zm9 0h7v7h-7Z",
};

const REPORTS_LINK = {
  href: "/reports",
  label: "Reports",
  path: "M5 3h14v18H5Zm3 4v2h8V7Zm0 4v2h8v-2Zm0 4v2h5v-2Z",
};

type NavLink = {
  href: string;
  label: string;
  shortcut?: string;
  path: string;
};

type SidebarProps = {
  onNavigate: () => void;
  open: boolean;
  collapsed: boolean;
};

export default function Sidebar({ onNavigate, open, collapsed }: SidebarProps) {
  const pathname = usePathname();

  function renderLink({ href, label, shortcut, path }: NavLink) {
    const active = pathname === href || pathname.startsWith(`${href}/`);
    const fullLabel = shortcut ? `${label} (${shortcut})` : label;

    return (
      <li key={href}>
        <Link
          href={href}
          className={`${styles["sidebar__link"]} ${
            shortcut ? styles["sidebar__link--shortcut"] : ""
          }`}
          aria-current={active ? "page" : undefined}
          title={fullLabel}
          aria-label={fullLabel}
          onClick={onNavigate}
        >
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d={path} fill="currentColor" />
          </svg>
          <span className={styles["sidebar__link-text"]}>
            {label}
            {shortcut && <kbd className={styles["sidebar__shortcut"]}>{shortcut}</kbd>}
          </span>
        </Link>
      </li>
    );
  }

  return (
    <aside
      id="app-sidebar"
      className={`${styles["sidebar"]} ${open ? styles["sidebar--open"] : ""} ${
        collapsed ? styles["sidebar--collapsed"] : ""
      }`}
      aria-label="Sections"
    >
      <div className={styles["sidebar__brand"]}>
        <Brand compact />
      </div>

      <nav className={styles["sidebar__nav"]}>
        <ul className={styles["sidebar__list"]}>
          {PRIMARY_LINKS.map(renderLink)}
          <li className={styles["sidebar__separator"]} aria-hidden="true" />
          {SECONDARY_LINKS.map(renderLink)}
          {renderLink(ADMIN_LINK)}
          {renderLink(REPORTS_LINK)}
        </ul>
      </nav>

      <Link
        href="/join-queue"
        className={styles["sidebar__cta"]}
        onClick={onNavigate}
      >
        + Join a queue
      </Link>
    </aside>
  );
}

