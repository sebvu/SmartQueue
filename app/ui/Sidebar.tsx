"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useSession } from "./SessionProvider";
import styles from "./sidebar/sidebar.module.css";

type NavItem = {
  href: string;
  label: string;
  icon: ReactNode;
};

type NavGroup = {
  heading: string;
  items: NavItem[];
};

const strokeProps = {
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 2,
  strokeLinecap: "round",
  strokeLinejoin: "round",
  "aria-hidden": true,
} as const;

const GROUPS: NavGroup[] = [
  {
    heading: "Main",
    items: [
      {
        href: "/home",
        label: "Home",
        icon: (
          <svg viewBox="0 0 24 24" {...strokeProps}>
            <path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
            <polyline points="9 22 9 12 15 12 15 22" />
          </svg>
        ),
      },
      {
        href: "/user-dashboard",
        label: "Dashboard",
        icon: (
          <svg viewBox="0 0 24 24" {...strokeProps}>
            <rect x="3" y="3" width="7" height="7" />
            <rect x="14" y="3" width="7" height="7" />
            <rect x="14" y="14" width="7" height="7" />
            <rect x="3" y="14" width="7" height="7" />
          </svg>
        ),
      },
      {
        href: "/join-queue",
        label: "Join Queue",
        icon: (
          <svg viewBox="0 0 24 24" {...strokeProps}>
            <circle cx="12" cy="12" r="10" />
            <line x1="12" y1="8" x2="12" y2="16" />
            <line x1="8" y1="12" x2="16" y2="12" />
          </svg>
        ),
      },
      {
        href: "/queue-status",
        label: "Queue Status",
        icon: (
          <svg viewBox="0 0 24 24" {...strokeProps}>
            <circle cx="12" cy="12" r="10" />
            <polyline points="12 6 12 12 16 14" />
          </svg>
        ),
      },
      {
        href: "/history",
        label: "History",
        icon: (
          <svg viewBox="0 0 24 24" {...strokeProps}>
            <path d="M3 3v5h5" />
            <path d="M3.05 13A9 9 0 1 0 6 5.3L3 8" />
            <path d="M12 7v5l4 2" />
          </svg>
        ),
      },
      {
        href: "/notifications",
        label: "Notifications",
        icon: (
          <svg viewBox="0 0 24 24" {...strokeProps}>
            <path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9" />
            <path d="M13.7 21a2 2 0 0 1-3.4 0" />
          </svg>
        ),
      },
    ],
  },
  {
    heading: "Account",
    items: [
      {
        href: "/profile",
        label: "Profile",
        icon: (
          <svg viewBox="0 0 24 24" {...strokeProps}>
            <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
            <circle cx="12" cy="7" r="4" />
          </svg>
        ),
      },
      {
        href: "/settings",
        label: "Settings",
        icon: (
          <svg viewBox="0 0 24 24" {...strokeProps}>
            <line x1="4" y1="21" x2="4" y2="14" />
            <line x1="4" y1="10" x2="4" y2="3" />
            <line x1="12" y1="21" x2="12" y2="12" />
            <line x1="12" y1="8" x2="12" y2="3" />
            <line x1="20" y1="21" x2="20" y2="16" />
            <line x1="20" y1="12" x2="20" y2="3" />
            <line x1="1" y1="14" x2="7" y2="14" />
            <line x1="9" y1="8" x2="15" y2="8" />
            <line x1="17" y1="16" x2="23" y2="16" />
          </svg>
        ),
      },
    ],
  },
  {
    heading: "Admin",
    items: [
      {
        href: "/admin-dashboard",
        label: "Admin Dashboard",
        icon: (
          <svg viewBox="0 0 24 24" {...strokeProps}>
            <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
          </svg>
        ),
      },
    ],
  },
];

type SidebarProps = {
  open: boolean;
  onClose: () => void;
};

export default function Sidebar({ open, onClose }: SidebarProps) {
  const pathname = usePathname();
  const { user, role } = useSession();

  // Account and admin navigation only make sense once a session exists.
  // The account-level ADMIN role is the only admin signal /api/auth/me exposes;
  // per-queue owner/admin access is not distinguishable here yet.
  const visibleGroups = GROUPS.filter((group) => {
    if (group.heading === "Admin") return role === "ADMIN";
    if (group.heading === "Account") return Boolean(user);
    return true;
  });

  return (
    <aside id="app-sidebar" className={styles.sidebar} inert={!open}>
      <div className={styles.sidebar__top}>
        <span className={styles.sidebar__brand}>Menu</span>
        <button
          type="button"
          className={styles.sidebar__toggle}
          onClick={onClose}
          aria-label="Close sidebar"
          aria-controls="app-sidebar"
          aria-expanded={open}
        >
          <svg
            className={styles["sidebar__toggle-icon"]}
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="m15 18-6-6 6-6" />
          </svg>
        </button>
      </div>
      <nav className={styles.sidebar__nav} aria-label="Primary">
        {visibleGroups.map((group) => (
          <div className={styles.sidebar__group} key={group.heading}>
            <p className={styles.sidebar__heading}>{group.heading}</p>
            <ul className={styles.sidebar__list}>
              {group.items.map((item) => {
                const isActive = pathname === item.href;

                return (
                  <li className={styles.sidebar__item} key={item.href}>
                    <Link
                      href={item.href}
                      className={`${styles["sidebar__link"]} ${styles["sidebar__link--context-md"]}`}
                      title={item.label}
                      aria-current={isActive ? "page" : undefined}
                    >
                      <span className={styles.sidebar__icon}>{item.icon}</span>
                      <span className={styles.sidebar__label}>{item.label}</span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>
    </aside>
  );
}