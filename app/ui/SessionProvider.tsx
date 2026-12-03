"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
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
  refresh: () => Promise<void>;
  logout: () => Promise<void>;
};

const SessionContext = createContext<SessionContextValue | null>(null);

export function SessionProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<SessionUser | null>(null);
  const [loading, setLoading] = useState(true);

  const applyResult = useCallback((result: ApiResult<SessionUser>) => {
    // A 401 is the normal signed-out answer, so null is not an error here.
    setUser(result.ok && result.data ? result.data : null);
    setLoading(false);
  }, []);

  const refresh = useCallback(async () => {
    setLoading(true);
    applyResult(await apiRequest<SessionUser>("/api/auth/me", "GET"));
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

  const logout = useCallback(async () => {
    await apiRequest("/api/auth/logout", "POST");
    setUser(null);
  }, []);

  const value = useMemo(
    () => ({
      user,
      role: user?.role ?? null,
      loading,
      refresh,
      logout,
    }),
    [user, loading, refresh, logout]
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