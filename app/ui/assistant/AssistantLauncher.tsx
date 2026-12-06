"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";

import { useAssistant } from "@/app/lib/AssistantContext";
import AssistantPanel from "./AssistantPanel";
import styles from "./assistant.module.css";

export default function AssistantLauncher() {
  const pathname = usePathname();
  const { open, nudge, openPanel, closePanel } = useAssistant();
  const hidden = pathname === "/queue-assistant" || pathname.startsWith("/queue-assistant/");

  const reason = typeof nudge === "number" ? (nudge > 0 ? `${nudge > 99 ? "99+" : nudge} unread` : "") : nudge;
  const label = reason ? `Queue assistant, ${reason}` : "Queue assistant";

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (!(event.ctrlKey || event.metaKey) || event.altKey) return;
      if (event.key.toLowerCase() !== "j") return;
      event.preventDefault();
      // The full page has no launcher, so the shortcut must keep its panel open.
      if (hidden) openPanel("page");
      else if (open) closePanel();
      else openPanel("floating");
    }

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [closePanel, hidden, open, openPanel]);

  if (hidden) return null;

  return (
    <>
      <button
        id="queue-assistant-launcher"
        type="button"
        className={styles["launcher"]}
        aria-expanded={open}
        aria-controls="queue-assistant-panel"
        aria-label={label}
        onClick={() => {
          if (open) closePanel();
          else openPanel("floating");
        }}
      >
        <svg
          viewBox="0 0 24 24"
          width="24"
          height="24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M21 11.5a8.5 8.5 0 0 1-8.5 8.5H4l3-3a8.5 8.5 0 1 1 14-5.5Z" />
          <path d="M8 11h.01M12 11h.01M16 11h.01" />
        </svg>
        {reason && (
          <span
            className={`${styles["launcher__badge"]} ${
              typeof nudge === "string" ? styles["launcher__badge--text"] : ""
            }`}
            aria-hidden="true"
          >
            {typeof nudge === "number" ? (nudge > 99 ? "99+" : nudge) : nudge}
          </span>
        )}
      </button>

      {open && <AssistantPanel variant="floating" />}
    </>
  );
}