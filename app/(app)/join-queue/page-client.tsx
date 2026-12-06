"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useQueue } from "@/app/lib/QueueContext";
import { apiGet } from "@/app/lib/api";
import { toService, type ApiQueueListItem } from "@/app/lib/apiMappers";
import type { Service } from "@/app/lib/types";
import styles from "@/app/ui/join-queue/join-queue.module.css";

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

  // Assistant links carry ?service=<id>; preselect it once the list is available.
  useEffect(() => {
    if (loadingServices) return;

    const wanted = new URLSearchParams(window.location.search).get("service");
    if (wanted && services.some((service) => service.id === wanted)) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- preselect from the URL
      setSelectedServiceId(wanted);
    }
  }, [loadingServices, services]);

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
    <div className={styles["join-queue"]}>
      <h1 className={styles["join-queue__title"]}>Join queue</h1>

      <p className={styles["join-queue__subtitle"]}>Select a service to join.</p>

      <div className={styles["join-queue__card"]}>
        {loadingServices ? (
          <p className={styles["join-queue__loading"]}>Loading available services...</p>
        ) : (
          <>
            {loadError && (
              <p className={styles["join-queue__alert"]} role="alert">
                {loadError}
              </p>
            )}

            {!loadError && services.length === 0 && (
              <p className={styles["join-queue__empty"]}>No services are currently available.</p>
            )}

            {!loadError && services.length > 0 && (
              <label className={styles["join-queue__picker"]}>
                <span className={styles["join-queue__picker-label"]}>Service</span>
                <select
                  className={styles["join-queue__select"]}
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
          <div className={styles["join-queue__detail"]}>
            <h2 className={styles["join-queue__detail-title"]}>{selectedService.name}</h2>

            <p className={styles["join-queue__detail-text"]}>{selectedService.description}</p>

            <dl className={styles["join-queue__facts"]}>
              <div>
                <dt className={styles["join-queue__fact-label"]}>Estimated wait</dt>
                <dd className={styles["join-queue__fact-value"]}>
                  {selectedService.estimatedWaitMinutes} min
                </dd>
              </div>
              <div>
                <dt className={styles["join-queue__fact-label"]}>People in queue</dt>
                <dd className={styles["join-queue__fact-value"]}>
                  {selectedService.queueLength}
                </dd>
              </div>
            </dl>

            <button
              className={styles["join-queue__join-button"]}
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
          <p className={styles["join-queue__alert"]} role="alert">
            {error}
          </p>
        )}

        {queueEntry && (
          <div className={styles["join-queue__current"]}>
            <p className={styles["join-queue__current-title"]}>
              You are currently in a queue.
            </p>
            <p className={styles["join-queue__current-text"]}>
              Please leave your current queue before joining another.
            </p>

            <button className={styles["join-queue__leave-button"]} onClick={leaveQueue}>
              Leave queue
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
