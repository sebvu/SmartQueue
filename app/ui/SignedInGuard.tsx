"use client";

import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";

// Public pages (home, registration) can come back from the bfcache or the router cache
// after someone signed in. `popstate` also fires before a public page commits, so the
// check runs on mount too; the focus refresh in SessionProvider covers the same window.
// A 401 keeps the cached signed-out page.
export default function SignedInGuard() {
  const router = useRouter();
  const seq = useRef(0);
  const controller = useRef<AbortController | null>(null);

  useEffect(() => {
    async function check() {
      // Cancel the previous check and let only the newest outcome act.
      controller.current?.abort();
      const id = ++seq.current;
      const current = new AbortController();
      controller.current = current;

      try {
        const res = await fetch("/api/auth/session", {
          credentials: "same-origin",
          signal: current.signal,
        });
        if (id !== seq.current || !res.ok) return;

        // The person may have left the public page while the request was in flight.
        const path = window.location.pathname;
        if (path === "/home" || path === "/registration") {
          router.replace("/user-dashboard");
        }
      } catch {
        // Aborted or unreachable: leave the cached page in place.
      }
    }

    const onPageShow = (event: PageTransitionEvent) => {
      if (event.persisted) void check();
    };
    const onPopState = () => void check();

    window.addEventListener("pageshow", onPageShow);
    window.addEventListener("popstate", onPopState);
    // Subscribe first, then check: this catches a Back that fired before the tree committed.
    void check();

    return () => {
      window.removeEventListener("pageshow", onPageShow);
      window.removeEventListener("popstate", onPopState);
      controller.current?.abort();
    };
  }, [router]);

  return null;
}