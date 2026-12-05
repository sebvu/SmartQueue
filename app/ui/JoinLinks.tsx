"use client";

import { useEffect, useState } from "react";
import QRCode from "qrcode";
import { apiRequest } from "@/app/lib/api";
import styles from "./queue-tools/queue-tools.module.css";

// Join links panel in the Manage queue view (owner or queue admin). Make a link that joins
// this queue, optionally limited to a number of joins or a number of hours, then share the
// link or its QR code. Links can be turned off.

type JoinLink = {
  linkId: string;
  token: string;
  path: string;
  createdAt: string;
  expiresAt: string | null;
  maxUses: number | null;
  useCount: number;
  status: "ACTIVE" | "EXPIRED" | "USED_UP" | "REVOKED";
};

const STATUS_LABEL: Record<JoinLink["status"], string> = {
  ACTIVE: "Active",
  EXPIRED: "Expired",
  USED_UP: "Used up",
  REVOKED: "Turned off",
};

function fullUrl(path: string): string {
  return typeof window === "undefined" ? path : `${window.location.origin}${path}`;
}

function when(iso: string): string {
  return new Date(iso).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
}

export default function JoinLinks({ queueId }: { queueId: string }) {
  const [links, setLinks] = useState<JoinLink[] | null>(null);
  const [maxUses, setMaxUses] = useState("");
  const [hours, setHours] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [qr, setQr] = useState<{ linkId: string; image: string } | null>(null);
  const [copied, setCopied] = useState<string | null>(null);

  const base = `/api/queues/${encodeURIComponent(queueId)}/links`;

  useEffect(() => {
    let cancelled = false;
    apiRequest<JoinLink[]>(base, "GET").then((result) => {
      if (!cancelled) setLinks(result.ok && result.data ? result.data : null);
    });
    return () => {
      cancelled = true;
    };
  }, [base]);

  if (links === null) return null; // cannot manage this queue, or still loading

  async function reload() {
    const result = await apiRequest<JoinLink[]>(base, "GET");
    if (result.ok && result.data) setLinks(result.data);
  }

  async function create(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setMessage(null);
    const result = await apiRequest<JoinLink>(base, "POST", {
      maxUses: maxUses === "" ? null : Number(maxUses),
      expiresInHours: hours === "" ? null : Number(hours),
    });
    if (!result.ok) setMessage(result.message ?? "Could not make the link.");
    else {
      setMaxUses("");
      setHours("");
    }
    await reload();
    setBusy(false);
  }

  async function turnOff(link: JoinLink) {
    setBusy(true);
    const result = await apiRequest<JoinLink>(`${base}/${link.linkId}`, "DELETE");
    if (!result.ok) setMessage(result.message ?? "Could not turn the link off.");
    if (qr?.linkId === link.linkId) setQr(null);
    await reload();
    setBusy(false);
  }

  async function showQr(link: JoinLink) {
    if (qr?.linkId === link.linkId) return setQr(null);
    const image = await QRCode.toDataURL(fullUrl(link.path), { width: 220, margin: 1 });
    setQr({ linkId: link.linkId, image });
  }

  async function copy(link: JoinLink) {
    try {
      await navigator.clipboard.writeText(fullUrl(link.path));
      setCopied(link.linkId);
      setTimeout(() => setCopied(null), 1500);
    } catch {
      setMessage("Could not copy. Select the link and copy it instead.");
    }
  }

  return (
    <section className={styles["queue-tools__section"]} aria-label="Join links">
      <h3 className={styles["queue-tools__title"]}>Join links and QR codes</h3>
      <p className={styles["queue-tools__hint"]}>
        Share a link or QR code that joins this queue. Leave a limit empty for no limit.
      </p>

      <form className={styles["queue-tools__row"]} onSubmit={create}>
        <label className={styles["queue-tools__field"]}>
          <span className={styles["queue-tools__label"]}>Stop after this many joins</span>
          <input className={styles["queue-tools__input"]} type="number" min={1} placeholder="No limit" value={maxUses} onChange={(e) => setMaxUses(e.target.value)} />
        </label>
        <label className={styles["queue-tools__field"]}>
          <span className={styles["queue-tools__label"]}>Expires after (hours)</span>
          <input className={styles["queue-tools__input"]} type="number" min={0.5} step={0.5} placeholder="Never" value={hours} onChange={(e) => setHours(e.target.value)} />
        </label>
        <button type="submit" className={styles["queue-tools__primary"]} disabled={busy}>
          Make link
        </button>
      </form>

      {links.length === 0 ? (
        <p className={styles["queue-tools__hint"]}>No join links yet.</p>
      ) : (
        <ul className={styles["queue-tools__list"]}>
          {links.map((link) => (
            <li key={link.linkId} className={styles["queue-tools__item"]}>
              <div className={styles["queue-tools__link-head"]}>
                <span
                  className={`${styles["queue-tools__pill"]} ${link.status === "ACTIVE" ? styles["queue-tools__pill--on"] : styles["queue-tools__pill--off"]}`}
                >
                  {STATUS_LABEL[link.status]}
                </span>
                <code className={styles["queue-tools__url"]}>{fullUrl(link.path)}</code>
              </div>
              <p className={styles["queue-tools__meta"]}>
                Joins: {link.useCount}
                {link.maxUses !== null ? ` of ${link.maxUses}` : ""} · {link.expiresAt ? `expires ${when(link.expiresAt)}` : "no expiry"} · made {when(link.createdAt)}
              </p>
              <div className={styles["queue-tools__actions"]}>
                <button type="button" className={styles["queue-tools__quiet"]} onClick={() => copy(link)} disabled={link.status !== "ACTIVE"}>
                  {copied === link.linkId ? "Copied" : "Copy link"}
                </button>
                <button type="button" className={styles["queue-tools__quiet"]} onClick={() => showQr(link)} disabled={link.status !== "ACTIVE"}>
                  {qr?.linkId === link.linkId ? "Hide QR code" : "Show QR code"}
                </button>
                {link.status === "ACTIVE" && (
                  <button type="button" className={styles["queue-tools__danger"]} onClick={() => turnOff(link)} disabled={busy}>
                    Turn off
                  </button>
                )}
              </div>
              {qr?.linkId === link.linkId && (
                // eslint-disable-next-line @next/next/no-img-element
                <img className={styles["queue-tools__qr"]} src={qr.image} alt="QR code for this join link" width={220} height={220} />
              )}
            </li>
          ))}
        </ul>
      )}

      {message && (
        <p role="alert" className={styles["queue-tools__error"]}>
          {message}
        </p>
      )}
    </section>
  );
}
