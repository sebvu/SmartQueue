"use client";

import {
  createContext,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from "react";

import type { QueueEntry, Service } from "./types";
import { apiRequest } from "./api";
import { toCurrentEntry } from "./apiMappers";
import { useSession } from "./SessionContext";

type QueueContextType = {
  queueEntry: QueueEntry | null;
  serviceName: string | null;
  error: string | null;
  joinQueue: (service: Service) => Promise<boolean>;
  leaveQueue: () => Promise<void>;
  refreshQueue: () => Promise<boolean>;
};

const QueueContext = createContext<QueueContextType | undefined>(undefined);

export function QueueProvider({ children }: { children: ReactNode }) {
  const { session, refresh } = useSession();
  const [error, setError] = useState<string | null>(null);

  // The snapshot already carries the current entries, most urgent first.
  const current = useMemo(() => {
    const entry = session.activeEntries[0];
    return entry ? toCurrentEntry(entry) : null;
  }, [session.activeEntries]);

  // Join a real queue through the backend, then adopt the rebuilt snapshot.
  async function joinQueue(service: Service): Promise<boolean> {
    setError(null);

    const result = await apiRequest(
      `/api/queues/${service.id}/join`,
      "POST"
    );

    if (result.ok) {
      const refreshed = await refresh();
      setError(refreshed ? null : "Joined, but your queue could not be refreshed.");
      return true;
    }

    // refresh() replaces the page with /home when the session is gone.
    if (result.status === 401) {
      await refresh();
      return false;
    }

    setError(result.message ?? "Could not join the queue.");

    return false;
  }

  // Leave the current queue through the backend, then adopt the rebuilt snapshot.
  async function leaveQueue(): Promise<void> {
    if (!current) return;

    setError(null);

    const result = await apiRequest(
      `/api/queues/${current.entry.serviceId}/leave`,
      "POST"
    );

    if (result.ok || result.status === 404) {
      const refreshed = await refresh();
      setError(refreshed ? null : "Left, but your queue could not be refreshed.");
      return;
    }

    // refresh() replaces the page with /home when the session is gone.
    if (result.status === 401) {
      await refresh();
      return;
    }

    setError(result.message ?? "Could not leave the queue.");
  }

  return (
    <QueueContext.Provider
      value={{
        queueEntry: current?.entry ?? null,
        serviceName: current?.serviceName ?? null,
        error,
        joinQueue,
        leaveQueue,
        refreshQueue: refresh,
      }}
    >
      {children}
    </QueueContext.Provider>
  );
}

export function useQueue() {
  const context = useContext(QueueContext);

  if (!context) {
    throw new Error("useQueue must be used inside QueueProvider");
  }

  return context;
}
