"use client";

import type { ReactNode } from "react";
import { usePathname } from "next/navigation";
import Sidebar from "@/app/ui/Sidebar";
import UserHeader from "@/app/ui/UserHeader";
import styles from "@/app/ui/app-shell/app-shell.module.css";

const PUBLIC_ROUTES = ["/", "/registration"];

export default function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const isPublic = PUBLIC_ROUTES.includes(pathname);

  if (isPublic) {
    return (
      <div className={`${styles["app-shell"]} ${styles["app-shell--public"]}`}>
        <div className={styles["app-shell__content"]}>{children}</div>
      </div>
    );
  }

  return (
    <div className={styles["app-shell"]}>
      <div className={styles["app-shell__sidebar"]}>
        <Sidebar />
      </div>
      <div className={styles["app-shell__header"]}>
        <UserHeader />
      </div>
      <main className={styles["app-shell__main"]}>{children}</main>
    </div>
  );
}