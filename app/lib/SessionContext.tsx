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

type SessionContextValue = {
  session: SessionSnapshot;
  refresh: () => Promise<void>;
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
  const router = useRouter();
  const mounted = useRef(true);
  const inFlight = useRef<Promise<void> | null>(null);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const refresh = useCallback((): Promise<void> => {
    // Share the running request so two quick refreshes cannot land out of order.
    if (inFlight.current) return inFlight.current;

    const run = (async () => {
      const result = await apiRequest<SessionSnapshot>("/api/auth/session", "GET");
      if (!mounted.current) return;

      if (result.ok && result.data) {
        setSession(result.data);
      } else if (result.status === 401) {
        // Keep the last snapshot while the redirect happens; the screen unmounts shortly.
        router.replace("/home");
      }
    })();

    inFlight.current = run;
    void run.finally(() => {
      if (inFlight.current === run) inFlight.current = null;
    });
    return run;
  }, [router]);

  const value = useMemo(() => ({ session, refresh }), [session, refresh]);

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession(): SessionContextValue {
  const context = useContext(SessionContext);

  if (!context) {
    throw new Error("useSession must be used inside a SessionProvider");
  }

  return context;
}