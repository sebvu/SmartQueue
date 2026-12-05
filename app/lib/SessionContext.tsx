"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useRouter } from "next/navigation";

import { apiRequest } from "./api";
import type { SessionSnapshot } from "@/app/lib/server/sessionService";

// Holds the snapshot the server built for the signed-in user and lets components refresh it
// after they change something (for example, joining a queue). A refresh that finds the
// session gone sends the person back to the signed-out home screen.

export type SessionContextValue = {
  session: SessionSnapshot;
  refresh: () => Promise<boolean>;
  lastFailed: boolean;
  isRefreshing: boolean;
};

const SessionContext = createContext<SessionContextValue | null>(null);

export function SessionProvider({
  initial,
  children,
}: {
  initial: SessionSnapshot;
  children: ReactNode;
}) {
  const [session, setSession] = useState(initial);
  const [lastFailed, setLastFailed] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const router = useRouter();
  const mounted = useRef(true);
  const seq = useRef(0);

  // A server re-render rebuilt the snapshot, so adopt it instead of drifting.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- adopt a rebuilt server snapshot
    setSession(initial);
  }, [initial]);

  const refresh = useCallback(async (): Promise<boolean> => {
    // A newer refresh always wins, even if an older response arrives after it.
    const id = ++seq.current;
    setIsRefreshing(true);

    const result = await apiRequest<SessionSnapshot>("/api/auth/session", "GET");
    // A superseded call reports success: the newer call owns the outcome.
    if (id !== seq.current) return true;

    setIsRefreshing(false);

    if (result.ok && result.data) {
      setLastFailed(false);
      if (mounted.current) setSession(result.data);

      // A restore can put a public page on screen before the old tree unmounts; finish
      // the redirect the public layout would have made.
      const path = window.location.pathname;
      if (path === "/home" || path === "/registration") {
        router.replace("/user-dashboard");
      }

      return true;
    }

    if (result.status === 401) {
      // Keep the last snapshot while the redirect happens; the screen unmounts shortly.
      // lastFailed stays as it was because the redirect is the feedback.
      router.replace("/home");
      return false;
    }

    setLastFailed(true);
    return false;
  }, [router]);

  // The server validated the cookie for this render, but it may have been invalidated
  // between that render and hydration, so confirm once on mount.
  useEffect(() => {
    mounted.current = true;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- validate the cookie once on mount
    void refresh();
    return () => {
      mounted.current = false;
    };
  }, [refresh]);

  // Returning to the tab re-reads the snapshot; every consumer (queue state included)
  // derives from it. History restores (Back/Forward) and bfcache restores can bring back
  // a cached signed-in page after logout, so those ask the server again too.
  useEffect(() => {
    const onFocus = () => void refresh();
    const onPageShow = (event: PageTransitionEvent) => {
      if (event.persisted) void refresh();
    };
    const onPopState = () => void refresh();

    window.addEventListener("focus", onFocus);
    window.addEventListener("pageshow", onPageShow);
    window.addEventListener("popstate", onPopState);

    return () => {
      window.removeEventListener("focus", onFocus);
      window.removeEventListener("pageshow", onPageShow);
      window.removeEventListener("popstate", onPopState);
    };
  }, [refresh]);

  const value = useMemo(
    () => ({ session, refresh, lastFailed, isRefreshing }),
    [session, refresh, lastFailed, isRefreshing]
  );

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession(): SessionContextValue {
  const context = useContext(SessionContext);

  if (!context) {
    throw new Error("useSession must be used inside a SessionProvider");
  }

  return context;
}
