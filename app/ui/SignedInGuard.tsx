"use client";

import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";

// Public pages (home, registration) can come back from the bfcache or the router cache
// after someone signed in. The server layout already decided on the first load, so only
// restored visits ask again; a 401 keeps the cached signed-out page.
export default function SignedInGuard() {
  const router = useRouter();
  const seq = useRef(0);

  useEffect(() => {
    async function check() {
      // A newer restore always wins, even if an older response arrives after it.
      const id = ++seq.current;

      try {
        const res = await fetch("/api/auth/session", { credentials: "same-origin" });
        if (id !== seq.current) return;
        if (res.ok) router.replace("/user-dashboard");
      } catch {
        // A network failure leaves the cached page in place.
      }
    }

    const onPageShow = (event: PageTransitionEvent) => {
      if (event.persisted) void check();
    };
    const onPopState = () => void check();

    window.addEventListener("pageshow", onPageShow);
    window.addEventListener("popstate", onPopState);

    return () => {
      window.removeEventListener("pageshow", onPageShow);
      window.removeEventListener("popstate", onPopState);
    };
  }, [router]);

  return null;
}