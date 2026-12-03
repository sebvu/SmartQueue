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
    <main className={`page ${styles["join-queue"]}`}>
      <header className="page__header">
        <h1
          className={`page__title ${styles["join-queue__title"]} ${styles["join-queue__title--context-xl"]}`}
        >
          Join Queue
        </h1>

        <p
          className={`page__subtitle ${styles["join-queue__subtitle"]} ${styles["join-queue__subtitle--context-sm"]}`}
        >
          Select a service to join.
        </p>
      </header>

      <section className={`card ${styles["join-queue__card"]}`}>
        {loadingServices ? (
          <p className={`${styles["join-queue__status"]} ${styles["join-queue__status--context-sm"]}`}>
            Loading available services...
          </p>
        ) : (
          <>
            {loadError && (
              <p
                className={`${styles["join-queue__alert"]} ${styles["join-queue__alert--context-sm"]}`}
                role="alert"
              >
                {loadError}
              </p>
            )}

            {!loadError && services.length === 0 && (
              <p className="empty-state">No services are currently available.</p>
            )}

            {!loadError && services.length > 0 && (
              <div className="form-field">
                <label
                  htmlFor="join-queue-service"
                  className={`form-field__label ${styles["join-queue__label--context-sm"]}`}
                >
                  Service
                </label>
                <select
                  id="join-queue-service"
                  className="form-field__input"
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
              </div>
            )}
          </>
        )}

        {selectedService && (
          <div className={styles["join-queue__detail"]}>
            <h2 className={`${styles["join-queue__detail-title"]} ${styles["join-queue__detail-title--context-md"]}`}>
              {selectedService.name}
            </h2>

            <p className={`${styles["join-queue__detail-text"]} ${styles["join-queue__detail-text--context-sm"]}`}>
              {selectedService.description}
            </p>

            <p className={`${styles["join-queue__detail-text"]} ${styles["join-queue__detail-text--context-sm"]}`}>
              Estimated wait: {selectedService.estimatedWaitMinutes} minutes
            </p>

            <p className={`${styles["join-queue__detail-text"]} ${styles["join-queue__detail-text--context-sm"]}`}>
              People in queue: {selectedService.queueLength}
            </p>

            <div className={styles["join-queue__actions"]}>
              <button
                className="button button--primary"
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
          </div>
        )}

        {error && (
          <p
            className={`${styles["join-queue__alert"]} ${styles["join-queue__alert--context-sm"]}`}
            role="alert"
          >
            {error}
          </p>
        )}

        {queueEntry && (
          <div className={styles["join-queue__notice"]}>
            <p className={styles["join-queue__detail-text"]}>
              You are currently in a queue.
            </p>
            <p className={styles["join-queue__detail-text"]}>
              Please leave your current queue before joining another.
            </p>

            <div className={styles["join-queue__actions"]}>
              <button className="button button--secondary" onClick={leaveQueue}>
                Leave Queue
              </button>
            </div>
          </div>
        )}
      </section>
    </main>
  );
}
