
"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useQueue } from "../lib/QueueContext";
import { apiGet } from "../lib/api";
import { toService, type ApiQueueListItem } from "../lib/apiMappers";
import type { Service } from "../lib/types";
import styles from "../ui/join-queue/join-queue.module.css";

export default function JoinQueuePage() {
  const router = useRouter();

  const [selectedServiceId, setSelectedServiceId] = useState("");
  const [services, setServices] = useState<Service[]>([]);
  const [loadingServices, setLoadingServices] = useState(true);
  const [joining, setJoining] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const { queueEntry, error, joinQueue, leaveQueue } = useQueue();

  useEffect(() => {
    let cancelled = false;

    async function loadServices() {
      setLoadingServices(true);
      setLoadError(null);

      const data = await apiGet<ApiQueueListItem[]>("/api/queues");

      if (cancelled) return;

      if (data) {
        setServices(data.map(toService));
      } else {
        setLoadError("Could not load available services. Please try again.");
      }

      setLoadingServices(false);
    }

    void loadServices();

    return () => {
      cancelled = true;
    };
  }, []);

  const selectedService = services.find(
    (service) => service.id === selectedServiceId
  );

  async function handleJoin() {
    if (!selectedService || !selectedService.isOpen || queueEntry || joining) {
      return;
    }

    setJoining(true);

    try {
      const joined = await joinQueue(selectedService);

      if (joined) {
        router.push("/queue-status");
      }
    } finally {
      setJoining(false);
    }
  }

  return (
    <main className={styles.container}>
      <h1>Join Queue</h1>

      <p>Select a service to join.</p>

      <div className={styles.card}>
        {loadingServices ? (
          <p>Loading available services...</p>
        ) : (
          <>
            {loadError && <p role="alert">{loadError}</p>}

            {!loadError && services.length === 0 && (
              <p>No services are currently available.</p>
            )}

            {!loadError && services.length > 0 && (
              <select
                value={selectedServiceId}
                onChange={(event) =>
                  setSelectedServiceId(event.target.value)
                }
                disabled={!!queueEntry}
              >
                <option value="">Select a service</option>

                {services.map((service) => (
                  <option
                    key={service.id}
                    value={service.id}
                    disabled={!service.isOpen}
                  >
                    {service.name}
                    {!service.isOpen ? " (Closed)" : ""}
                  </option>
                ))}
              </select>
            )}
          </>
        )}

        {selectedService && (
          <div>
            <h2>{selectedService.name}</h2>

            <p>{selectedService.description}</p>

            <p>
              Estimated wait: {selectedService.estimatedWaitMinutes} minutes
            </p>

            <p>People in queue: {selectedService.queueLength}</p>

            <button
              onClick={handleJoin}
              disabled={
                !selectedService.isOpen ||
                !!queueEntry ||
                joining ||
                loadingServices
              }
            >
              {joining ? "Joining..." : "Join Queue"}
            </button>
          </div>
        )}

        {error && <p role="alert">{error}</p>}

        {queueEntry && (
          <div>
            <p>You are currently in a queue.</p>
            <p>Please leave your current queue before joining another.</p>

            <button onClick={leaveQueue}>
              Leave Queue
            </button>
          </div>
        )}
      </div>
    </main>
  );
}
