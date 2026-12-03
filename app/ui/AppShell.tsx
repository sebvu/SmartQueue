"use client";

import { useState, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import Sidebar from "@/app/ui/Sidebar";
import UserHeader from "@/app/ui/UserHeader";
import styles from "@/app/ui/app-shell/app-shell.module.css";

const PUBLIC_ROUTES = ["/", "/registration"];

export default function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const isPublic = PUBLIC_ROUTES.includes(pathname);
  const [sidebarOpen, setSidebarOpen] = useState(true);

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