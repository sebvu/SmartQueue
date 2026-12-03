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
import { apiRequest, type ApiResult } from "@/app/lib/api";

// The session cookie is HttpOnly, so the browser never exposes the token to JS.
// This store only mirrors the public account returned by GET /api/auth/me.

export type SessionRole = "USER" | "ADMIN";

export type SessionUser = {
  userId: string;
  name: string;
  email: string;
  role: SessionRole;
  authProvider: string;
  createdAt: string;
};

type SessionContextValue = {
  user: SessionUser | null;
  role: SessionRole | null;
  loading: boolean;
  // Changes on login and logout so dependent stores remount even when the same
  // account signs back in.
  sessionVersion: number;
  refresh: () => Promise<void>;
  logout: () => Promise<void>;
};

const SessionContext = createContext<SessionContextValue | null>(null);

function isApiRequest(input: RequestInfo | URL): boolean {
  const url =
    typeof input === "string"
      ? input
      : input instanceof URL
        ? input.href
        : input.url;

  try {
    return new URL(url, window.location.origin).pathname.startsWith("/api/");
  } catch {
    return false;
  }
}

export function SessionProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const [user, setUser] = useState<SessionUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [sessionVersion, setSessionVersion] = useState(0);
  // Refs let the fetch interceptor read the current identity without being
  // reinstalled on every session change.
  const userRef = useRef<SessionUser | null>(null);
  const redirectingRef = useRef(false);

  const applyResult = useCallback((result: ApiResult<SessionUser>) => {
    // A 401 is the normal signed-out answer, so null is not an error here.
    const nextUser = result.ok && result.data ? result.data : null;
    userRef.current = nextUser;
    if (nextUser) redirectingRef.current = false;
    setUser(nextUser);
    setLoading(false);
  }, []);

  const refresh = useCallback(async () => {
    setLoading(true);
    applyResult(await apiRequest<SessionUser>("/api/auth/me", "GET"));
    // Bump even when the identity is unchanged so a fresh sign-in discards any
    // queue or notification state left behind by an earlier account.
    setSessionVersion((version) => version + 1);
  }, [applyResult]);

  useEffect(() => {
    let active = true;
    void apiRequest<SessionUser>("/api/auth/me", "GET").then((result) => {
      if (active) applyResult(result);
    });
    return () => {
      active = false;
    };
  }, [applyResult]);

  // A 401 on any normal fetch means the cookie expired. Drop the session once so
  // the session boundary clears queue/notification state, then send the user to
  // the registration screen. Concurrent 401s only redirect the first time.
  const expireSession = useCallback(() => {
    if (!userRef.current || redirectingRef.current) return;

    redirectingRef.current = true;
    userRef.current = null;
    setUser(null);
    router.replace("/registration");
  }, [router]);

  useEffect(() => {
    const originalFetch = window.fetch;

    window.fetch = async (input, init) => {
      const response = await originalFetch(input, init);
      if (response.status === 401 && isApiRequest(input)) {
        expireSession();
      }
      return response;
    };

    return () => {
      window.fetch = originalFetch;
    };
  }, [expireSession]);

  const logout = useCallback(async () => {
    try {
      await apiRequest("/api/auth/logout", "POST");
    } finally {
      userRef.current = null;
      setUser(null);
      setSessionVersion((version) => version + 1);
    }
  }, []);

  const value = useMemo(
    () => ({
      user,
      role: user?.role ?? null,
      loading,
      sessionVersion,
      refresh,
      logout,
    }),
    [user, loading, sessionVersion, refresh, logout]
  );

  return (
    <SessionContext.Provider value={value}>{children}</SessionContext.Provider>
  );
}

export function useSession(): SessionContextValue {
  const context = useContext(SessionContext);
  if (!context) {
    throw new Error("useSession must be used inside a SessionProvider");
  }
  return context;
}