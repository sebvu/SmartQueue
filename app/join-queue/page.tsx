
"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useQueue } from "../lib/QueueContext";
import { apiGet } from "../lib/api";
import { toService, type ApiQueueListItem } from "../lib/apiMappers";
import type { Service } from "../lib/types";
import AppShell from "../ui/AppShell";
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
    <AppShell>
      <main className={styles.container}>
        <h1 className={styles.title}>Join queue</h1>

        <p className={styles.subtitle}>Select a service to join.</p>

        <div className={styles.card}>
          {loadingServices ? (
            <p className={styles.loading}>Loading available services...</p>
          ) : (
            <>
              {loadError && (
                <p className={styles.alert} role="alert">
                  {loadError}
                </p>
              )}

              {!loadError && services.length === 0 && (
                <p className={styles.empty}>No services are currently available.</p>
              )}

              {!loadError && services.length > 0 && (
                <label className={styles.picker}>
                  <span className={styles.pickerLabel}>Service</span>
                  <select
                    className={styles.select}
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
                </label>
              )}
            </>
          )}

          {selectedService && (
            <div className={styles.detail}>
              <h2 className={styles.detailTitle}>{selectedService.name}</h2>

              <p className={styles.detailText}>{selectedService.description}</p>

              <dl className={styles.facts}>
                <div>
                  <dt className={styles.factLabel}>Estimated wait</dt>
                  <dd className={styles.factValue}>
                    {selectedService.estimatedWaitMinutes} min
                  </dd>
                </div>
                <div>
                  <dt className={styles.factLabel}>People in queue</dt>
                  <dd className={styles.factValue}>
                    {selectedService.queueLength}
                  </dd>
                </div>
              </dl>

              <button
                className={styles.joinButton}
                onClick={handleJoin}
                disabled={
                  !selectedService.isOpen ||
                  !!queueEntry ||
                  joining ||
                  loadingServices
                }
              >
                {joining ? "Joining..." : "Join queue"}
              </button>
            </div>
          )}

          {error && (
            <p className={styles.alert} role="alert">
              {error}
            </p>
          )}

          {queueEntry && (
            <div className={styles.current}>
              <p className={styles.currentTitle}>
                You are currently in a queue.
              </p>
              <p className={styles.currentText}>
                Please leave your current queue before joining another.
              </p>

              <button className={styles.leaveButton} onClick={leaveQueue}>
                Leave queue
              </button>
            </div>
          )}
        </div>
      </main>
    </AppShell>
  );
}
