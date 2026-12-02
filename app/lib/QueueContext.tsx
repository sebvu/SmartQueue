
"use client";

import {
  createContext,
  useContext,
  useEffect,
  useState,
  useCallback,
  type ReactNode,
} from "react";

import type { QueueEntry, Service } from "./types";
import { apiRequest } from "./api";
import { toCurrentEntry, type ApiMyEntry } from "./apiMappers";

type QueueContextType = {
  queueEntry: QueueEntry | null;
  serviceName: string | null;
  error: string | null;
  loading: boolean;
  joinQueue: (service: Service) => Promise<boolean>;
  leaveQueue: () => Promise<void>;
  refreshQueue: () => Promise<void>;
};

const QueueContext = createContext<QueueContextType | undefined>(undefined);

export function QueueProvider({ children }: { children: ReactNode }) {
  const [queueEntry, setQueueEntry] = useState<QueueEntry | null>(null);
  const [serviceName, setServiceName] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  // Retrieve the user's actual queue entry from the backend.
  const refreshQueue = useCallback(async () => {
    setLoading(true);
    setError(null);

    const result = await apiRequest<ApiMyEntry[]>(
      "/api/me/entries",
      "GET"
    );

    if (!result.ok) {
      setError(
        result.message ??
          (result.status === 401
            ? "Please log in to view your queue."
            : "Could not load your queue.")
      );

      setLoading(false);
      return;
    }

    const entries = result.data ?? [];

    if (entries.length === 0) {
      setQueueEntry(null);
      setServiceName(null);
    } else {
      const current = toCurrentEntry(entries[0]);
      setQueueEntry(current.entry);
      setServiceName(current.serviceName);
    }

    setLoading(false);
  }, []);

  // Load queue information when the application starts.
  useEffect(() => {
    void refreshQueue();
  }, [refreshQueue]);

  // Join a real queue through the backend.
  async function joinQueue(service: Service): Promise<boolean> {
    setError(null);

    const result = await apiRequest<ApiMyEntry>(
      `/api/queues/${service.id}/join`,
      "POST"
    );

    if (result.ok && result.data) {
      const current = toCurrentEntry(result.data);

      setQueueEntry(current.entry);
      setServiceName(current.serviceName);

      return true;
    }

    setError(
      result.message ??
        (result.status === 401
          ? "Please log in before joining a queue."
          : "Could not join the queue.")
    );

    return false;
  }

  // Leave the current queue through the backend.
  async function leaveQueue(): Promise<void> {
    if (!queueEntry) return;

    setError(null);

    const result = await apiRequest(
      `/api/queues/${queueEntry.serviceId}/leave`,
      "POST"
    );

    if (result.ok || result.status === 404) {
      setQueueEntry(null);
      setServiceName(null);
      return;
    }

    setError(
      result.message ??
        (result.status === 401
          ? "Please log in to leave your queue."
          : "Could not leave the queue.")
    );
  }

  return (
    <QueueContext.Provider
      value={{
        queueEntry,
        serviceName,
        error,
        loading,
        joinQueue,
        leaveQueue,
        refreshQueue,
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
