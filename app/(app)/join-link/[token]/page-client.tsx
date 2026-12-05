"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { apiRequest } from "@/app/lib/api";
import styles from "@/app/ui/queue-tools/join-link.module.css";

type LinkInfo = {
  queueId: string;
  queueName: string;
  description: string;
  queueOpen: boolean;
  status: "ACTIVE" | "EXPIRED" | "USED_UP" | "REVOKED";
};

const STOPPED: Record<Exclude<LinkInfo["status"], "ACTIVE">, string> = {
  EXPIRED: "This join link has expired.",
  USED_UP: "This join link has been used the maximum number of times.",
  REVOKED: "This join link was turned off.",
};

export default function PageClient({ token }: { token: string }) {
  const router = useRouter();
  const [info, setInfo] = useState<LinkInfo | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [joining, setJoining] = useState(false);

  useEffect(() => {
    let cancelled = false;
    apiRequest<LinkInfo>(`/api/join-links/${encodeURIComponent(token)}`, "GET").then((result) => {
      if (cancelled) return;
      if (result.ok && result.data) setInfo(result.data);
      else setProblem(result.message ?? "This join link does not work.");
    });
    return () => {
      cancelled = true;
    };
  }, [token]);

  async function join() {
    setJoining(true);
    setProblem(null);
    const result = await apiRequest(`/api/join-links/${encodeURIComponent(token)}`, "POST");
    if (result.ok) {
      router.push("/queue-status");
      router.refresh();
    } else {
      setProblem(result.message ?? "Could not join the queue.");
      setJoining(false);
    }
  }

  const stopped = info && info.status !== "ACTIVE" ? STOPPED[info.status] : null;

  return (
    <main className={styles["join-link"]}>
      <p className={styles["join-link__eyebrow"]}>Join link</p>
      {!info && !problem && <p className={styles["join-link__text"]}>Checking the link…</p>}
      {info && (
        <>
          <h1 className={styles["join-link__title"]}>{info.queueName}</h1>
          {info.description && <p className={styles["join-link__text"]}>{info.description}</p>}
          {stopped ? (
            <p className={styles["join-link__notice"]}>{stopped}</p>
          ) : !info.queueOpen ? (
            <p className={styles["join-link__notice"]}>This queue is closed right now. Try again later.</p>
          ) : (
            <button type="button" className={styles["join-link__button"]} onClick={join} disabled={joining}>
              {joining ? "Joining…" : "Join this queue"}
            </button>
          )}
        </>
      )}
      {problem && (
        <p role="alert" className={styles["join-link__notice"]}>
          {problem}
        </p>
      )}
      <Link href="/join-queue" className={styles["join-link__back"]}>
        See all queues
      </Link>
    </main>
  );
}
