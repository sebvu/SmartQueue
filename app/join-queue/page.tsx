"use client";

import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { useQueueState } from "../ui/useQueueState";
import { useSession } from "../ui/SessionProvider";
import { apiGet } from "../lib/api";
import { toService, type ApiQueueListItem } from "../lib/apiMappers";
import type { Service } from "../lib/types";
import styles from "../ui/join-queue/join-queue.module.css";

export default function JoinQueuePage() {
  return (
    <Suspense fallback={<JoinQueueFallback />}>
      <JoinQueueContent />
    </Suspense>
  );
}

function JoinQueueFallback() {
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
        <p
          className={`${styles["join-queue__status"]} ${styles["join-queue__status--context-sm"]}`}
        >
          Loading available services...
        </p>
      </section>
    </main>
  );
}

function JoinQueueContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const requestedServiceId = searchParams.get("service") ?? "";

  const [selectedServiceId, setSelectedServiceId] = useState("");
  const [services, setServices] = useState<Service[]>([]);
  const [loadingServices, setLoadingServices] = useState(true);
  const [joining, setJoining] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [requestedServiceMissing, setRequestedServiceMissing] = useState(false);
  const [reloadToken, setReloadToken] = useState(0);

  const { state: queueState, error: queueError, joinQueue, leaveQueue } =
    useQueueState();
  const { refresh: refreshSession } = useSession();
  const inQueue = queueState.status === "in-queue";
  const signedOut = queueState.status === "signed-out";

  async function retry() {
    // Re-check the session first: a direct API failure can leave the page
    // mounted even though the guard would normally have redirected.
    await refreshSession();
    setReloadToken((token) => token + 1);
  }

  useEffect(() => {
    let cancelled = false;

    async function loadServices() {
      setLoadingServices(true);
      setLoadError(null);
      setRequestedServiceMissing(false);

      const data = await apiGet<ApiQueueListItem[]>("/api/queues");

      if (cancelled) return;

      if (data) {
        const loadedServices = data.map(toService);
        setServices(loadedServices);

        if (requestedServiceId) {
          if (loadedServices.some((service) => service.id === requestedServiceId)) {
            setSelectedServiceId(requestedServiceId);
          } else {
            setSelectedServiceId("");
            setRequestedServiceMissing(true);
          }
        }
      } else {
        setLoadError("Could not load available services. Please try again.");
      }

      setLoadingServices(false);
    }

    void loadServices();

    return () => {
      cancelled = true;
    };
  }, [requestedServiceId, reloadToken]);

  const selectedService = services.find(
    (service) => service.id === selectedServiceId
  );

  async function handleJoin() {
    if (!selectedService || !selectedService.isOpen || inQueue || joining) {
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
              <>
                <p
                  className={`${styles["join-queue__alert"]} ${styles["join-queue__alert--context-sm"]}`}
                  role="alert"
                >
                  {loadError}
                </p>

                <div className={styles["join-queue__actions"]}>
                  <button
                    type="button"
                    className="button button--secondary"
                    onClick={() => void retry()}
                    disabled={loadingServices}
                  >
                    Try again
                  </button>
                </div>
              </>
            )}

            {!loadError && services.length === 0 && (
              <p className="empty-state">No services are currently available.</p>
            )}

            {!loadError && requestedServiceMissing && (
              <p
                className={`${styles["join-queue__status"]} ${styles["join-queue__status--context-sm"]}`}
                role="status"
              >
                The service from your link is no longer available. Choose a
                service below.
              </p>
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
                  disabled={inQueue}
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
                  inQueue ||
                  signedOut ||
                  joining ||
                  loadingServices
                }
              >
                {joining ? "Joining..." : "Join Queue"}
              </button>
            </div>
          </div>
        )}

        {signedOut && (
          <div className={styles["join-queue__notice"]}>
            <p className={styles["join-queue__detail-text"]}>
              You are signed out.
            </p>
            <p className={styles["join-queue__detail-text"]}>
              {queueError
                ? "Your session could not be confirmed, so joining is unavailable."
                : "Sign in to join a queue."}
            </p>

            <div className={styles["join-queue__actions"]}>
              <Link className="button button--secondary" href="/registration">
                Sign in
              </Link>
              <button
                type="button"
                className="button button--secondary"
                onClick={() => void retry()}
                disabled={loadingServices}
              >
                Try again
              </button>
            </div>
          </div>
        )}

        {queueError && queueState.status !== "signed-out" && (
          <p
            className={`${styles["join-queue__alert"]} ${styles["join-queue__alert--context-sm"]}`}
            role="alert"
          >
            {queueError}
          </p>
        )}

        {queueState.status === "in-queue" && (
          <div className={styles["join-queue__notice"]}>
            <p className={styles["join-queue__detail-text"]}>
              You are currently in the{" "}
              {queueState.serviceName ?? "selected"} queue.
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
