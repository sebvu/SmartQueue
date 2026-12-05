"use client";

import {
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import AppHeader from "./AppHeader";
import Sidebar from "./Sidebar";
import styles from "./app-shell/app-shell.module.css";

const MOBILE = "(max-width: 40rem)";

const mobileQuery = () => window.matchMedia(MOBILE);

function subscribeMobile(onChange: () => void) {
  const query = mobileQuery();
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}

function isMobile() {
  return mobileQuery().matches;
}

export default function AppShell({ children }: { children: ReactNode }) {
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  // Keep the header's label and aria-expanded truthful at the breakpoint.
  const mobile = useSyncExternalStore(subscribeMobile, isMobile, () => false);
  const navOpen = mobile ? mobileOpen : !collapsed;
  const toggleRef = useRef<HTMLButtonElement>(null);
  const sidebarRef = useRef<HTMLDivElement>(null);
  const wasOpen = useRef(false);

  function toggleNav() {
    if (mobile) {
      setMobileOpen((open) => !open);
    } else {
      setCollapsed((value) => !value);
    }
  }

  // Move focus into the sheet when it opens and back to the toggle when it closes.
  useEffect(() => {
    if (mobileOpen) {
      sidebarRef.current?.querySelector<HTMLElement>("a")?.focus({ preventScroll: true });
      wasOpen.current = true;
    } else if (wasOpen.current) {
      toggleRef.current?.focus();
      wasOpen.current = false;
    }
  }, [mobileOpen]);

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape" && mobileOpen) setMobileOpen(false);
      // The sheet precedes the header in DOM order, so wrap Shift+Tab back to the toggle.
      if (event.key === "Tab" && event.shiftKey && mobileOpen) {
        const first = sidebarRef.current?.querySelector<HTMLElement>("a");
        if (first && document.activeElement === first) {
          event.preventDefault();
          toggleRef.current?.focus();
        }
      }
    }

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [mobileOpen]);

  return (
    <div
      className={`${styles["app-shell"]} ${
        collapsed ? styles["app-shell--collapsed"] : ""
      }`}
    >
      <div className={styles["app-shell__sidebar"]} ref={sidebarRef}>
        <Sidebar
          onNavigate={() => setMobileOpen(false)}
          open={mobileOpen}
          collapsed={collapsed}
        />
      </div>

      {mobileOpen && (
        <button
          type="button"
          className={styles["app-shell__scrim"]}
          aria-label="Close navigation"
          onClick={() => setMobileOpen(false)}
        />
      )}

      <div className={styles["app-shell__body"]}>
        <AppHeader
          navOpen={navOpen}
          onToggleNav={toggleNav}
          toggleRef={toggleRef}
          hideBrand={mobile && mobileOpen}
        />
        <main className={styles["app-shell__main"]}>{children}</main>
      </div>
    </div>
  );
}