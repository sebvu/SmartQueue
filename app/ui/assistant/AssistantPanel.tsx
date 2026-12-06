"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
} from "react";
import { useRouter } from "next/navigation";

import { useAssistant, type AssistantMessage } from "@/app/lib/AssistantContext";
import { defaultSuggestions, SCREEN_PATHS } from "@/app/lib/assistantScreens";
import type { AssistantActionView } from "@/app/lib/assistantTypes";
import { useSession } from "@/app/lib/SessionContext";
import AssistantBlocks from "./AssistantBlocks";
import styles from "./assistant.module.css";

const MAX_MESSAGE_LENGTH = 500;
const COUNT_FROM = 450;

function formatEntrySummary(messages: AssistantMessage[]): string {
  return messages.length === 1 ? "1 message" : `${messages.length} messages`;
}

function actionKey(action: AssistantActionView): string {
  return [
    action.type,
    "queueId" in action ? action.queueId : "",
    "entryId" in action ? action.entryId : "",
    "screen" in action ? action.screen : "",
    "report" in action ? action.report : "",
    "format" in action ? action.format : "",
  ].join("|");
}

export default function AssistantPanel({ variant }: { variant: "floating" | "page" }) {
  const {
    messages,
    pending,
    suggestions,
    aiConfigured,
    closePanel,
    ask,
    runAction,
    retryLast,
    sendFeedback,
  } = useAssistant();
  const { session, refresh } = useSession();
  const router = useRouter();

  const [text, setText] = useState("");
  const [feedback, setFeedback] = useState<Record<string, boolean>>({});

  const panelRef = useRef<HTMLDivElement>(null);
  const transcriptRef = useRef<HTMLOListElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const launcherRef = useRef<HTMLElement | null>(null);

  const effectiveSuggestions = useMemo(() => {
    // The provider keeps admin prompts on the assistant route; drop them for non-staff.
    if (!session.canManage && suggestions.includes("What needs approval?")) {
      return defaultSuggestions("dashboard");
    }
    return suggestions;
  }, [session.canManage, suggestions]);

  const back = useCallback(() => {
    if (variant === "page") {
      if (window.history.length > 1) router.back();
      else router.push("/user-dashboard");
      return;
    }
    closePanel();
  }, [closePanel, router, variant]);

  // Remember the trigger and move focus into the dialog. The page variant has no launcher.
  useEffect(() => {
    launcherRef.current = document.getElementById("queue-assistant-launcher");
    closeRef.current?.focus({ preventScroll: true });
    return () => {
      if (variant === "floating") {
        launcherRef.current?.focus({ preventScroll: true });
      }
    };
  }, [variant]);

  // Keep the newest turn in view.
  useEffect(() => {
    const transcript = transcriptRef.current;
    if (transcript) transcript.scrollTop = transcript.scrollHeight;
  }, [messages.length, pending]);

  // Grow the textarea by rows, capped at four.
  useEffect(() => {
    const area = textareaRef.current;
    if (!area) return;
    area.style.height = "auto";
    area.style.height = `${area.scrollHeight}px`;
  }, [text]);

  function send(raw: string) {
    const value = raw.trim();
    if (!value || pending > 0) return;
    setText("");
    void ask(value);
  }

  function submit() {
    send(text);
  }

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === "Escape") {
      event.stopPropagation();
      back();
      return;
    }

    if (event.key !== "Tab") return;

    const focusable = Array.from(
      panelRef.current?.querySelectorAll<HTMLElement>(
        'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])'
      ) ?? []
    ).filter((element) => element.offsetParent !== null);

    if (focusable.length === 0) return;
    const first = focusable[0];
    const last = focusable[focusable.length - 1];

    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  }

  function renderChip(action: AssistantActionView) {
    const toneClass =
      action.tone === "primary"
        ? styles["chip--primary"]
        : action.tone === "danger"
          ? styles["chip--danger"]
          : styles["chip--ghost"];

    if (action.type === "go") {
      return (
        <button
          key={`go-${action.screen}-${action.label}`}
          type="button"
          className={`${styles["chip"]} ${toneClass}`}
          onClick={() => router.push(SCREEN_PATHS[action.screen])}
        >
          {action.label}
        </button>
      );
    }

    if (action.type === "download_report") {
      return (
        <a
          key={`download-${action.report}-${action.format}`}
          className={`${styles["chip"]} ${toneClass}`}
          href={`/api/admin/reports?type=${action.report}&format=${action.format}`}
          download
        >
          {action.label}
        </a>
      );
    }

    if (action.type === "refresh") {
      return (
        <button
          key={`refresh-${action.label}`}
          type="button"
          className={`${styles["chip"]} ${toneClass}`}
          onClick={() => void refresh()}
        >
          {action.label}
        </button>
      );
    }

    return (
      <button
        key={actionKey(action)}
        type="button"
        className={`${styles["chip"]} ${toneClass}`}
        disabled={pending > 0}
        onClick={() => void runAction(action, action.label, action)}
      >
        {action.label}
      </button>
    );
  }

  function renderMessage(message: AssistantMessage) {
    if (message.role === "user") {
      return (
        <li key={message.id} className={styles["turn--user"]}>
          <p className={styles["bubble"]}>{message.text}</p>
          {message.action && (
            <span className={`${styles["chip"]} ${styles["chip--ghost"]} ${styles["chip--static"]}`}>
              {message.action.label}
            </span>
          )}
        </li>
      );
    }

    if (message.error) {
      return (
        <li key={message.id} className={styles["turn--assistant"]}>
          <div className={`${styles["bubble"]} ${styles["bubble--error"]}`} role="alert">
            <p>{message.text}</p>
            <button
              type="button"
              className={`${styles["chip"]} ${styles["chip--ghost"]}`}
              disabled={pending > 0}
              onClick={() => void retryLast()}
            >
              Retry
            </button>
          </div>
        </li>
      );
    }

    return (
      <li key={message.id} className={styles["turn--assistant"]}>
        <div className={styles["bubble"]}>
          <p>{message.text}</p>
          {message.reply?.source === "basic" && (
            <p className={styles["source-tag"]}>Basic help</p>
          )}
          {message.reply?.blocks.map((block, index) => (
            <AssistantBlocks key={index} block={block} />
          ))}
        </div>

        {message.reply && message.reply.actions.length > 0 && (
          <div className={styles["chip-row"]}>
            {message.reply.actions.map(renderChip)}
          </div>
        )}

        {message.reply && (
          <div className={styles["feedback"]}>
            <button
              type="button"
              className={styles["thumbs"]}
              aria-label="Helpful"
              aria-pressed={feedback[message.id] === true}
              disabled={Boolean(message.feedback)}
              onClick={() => {
                setFeedback((previous) => ({ ...previous, [message.id]: true }));
                void sendFeedback(message.id, true);
              }}
            >
              <span aria-hidden="true">👍</span>
            </button>
            <button
              type="button"
              className={`${styles["thumbs"]} ${styles["thumbs--down"]}`}
              aria-label="Not helpful"
              aria-pressed={feedback[message.id] === false}
              disabled={Boolean(message.feedback)}
              onClick={() => {
                setFeedback((previous) => ({ ...previous, [message.id]: false }));
                void sendFeedback(message.id, false);
              }}
            >
              <span aria-hidden="true">👎</span>
            </button>
          </div>
        )}
      </li>
    );
  }

  const empty = messages.length === 0;
  const entry = session.activeEntries[0] ?? null;

  return (
    <div
      ref={panelRef}
      id="queue-assistant-panel"
      className={`${styles["panel"]} ${variant === "page" ? styles["panel--page"] : ""}`}
      role="dialog"
      aria-modal="true"
      aria-labelledby="queue-assistant-heading"
      onKeyDown={onKeyDown}
    >
      {variant === "floating" && (
        <span className={styles["grabber"]} aria-hidden="true" />
      )}

      <header className={styles["panel__header"]}>
        <div>
          <h2 id="queue-assistant-heading" className={styles["panel__title"]}>
            Queue assistant
          </h2>
          <p className={styles["panel__meta"]}>{aiConfigured ? "AI" : "Basic help"}</p>
        </div>
        <button
          ref={closeRef}
          type="button"
          className={styles["panel__close"]}
          onClick={back}
        >
          {variant === "page" ? "Back to page" : "Minimise"}
        </button>
      </header>

      <div className={styles["panel__body"]}>
        {empty ? (
          <div className={styles["empty"]}>
            <p className={styles["empty__summary"]} role="status">
              {entry
                ? `${entry.entry.status === "SERVING" ? "You are being served at" : entry.entry.status === "FIRST_IN_LINE" ? "You are next at" : entry.entry.status === "PENDING_APPROVAL" ? "You are waiting for approval at" : "You are in line at"} ${entry.queue?.name ?? "your queue"}.`
                : "You are not in a queue right now."}
              {session.activeEntries.length > 1
                ? ` ${session.activeEntries.length} active queues.`
                : ""}
            </p>
            <p className={styles["empty__count"]}>
              {session.unreadCount > 0
                ? `${session.unreadCount} unread notification${session.unreadCount === 1 ? "" : "s"}.`
                : "No unread notifications."}
            </p>
            {session.canManage && (
              <button
                type="button"
                className={`${styles["chip"]} ${styles["chip--primary"]}`}
                onClick={() => send("What needs approval?")}
              >
                Approvals waiting
              </button>
            )}
            <div
              className={styles["suggestions"]}
              role="group"
              aria-label="Suggested questions"
            >
              {effectiveSuggestions.slice(0, 3).map((suggestion) => (
                <button
                  key={suggestion}
                  type="button"
                  className={`${styles["chip"]} ${styles["chip--ghost"]}`}
                  onClick={() => send(suggestion)}
                >
                  {suggestion}
                </button>
              ))}
            </div>
          </div>
        ) : (
          <>
            <ol
              ref={transcriptRef}
              className={styles["transcript"]}
              role="log"
              aria-label="Queue conversation"
              aria-live="polite"
            >
              {messages.map(renderMessage)}
            </ol>

            {pending > 0 && (
              <p className={styles["pending"]} role="status" aria-live="polite">
                <span className={styles["pending__dots"]} aria-hidden="true">
                  <span />
                  <span />
                  <span />
                </span>
                <span className="sr-only">Assistant is answering</span>
              </p>
            )}
          </>
        )}
      </div>

      {!empty && effectiveSuggestions.length > 0 && pending === 0 && (
        <div
          className={styles["suggestions"]}
          role="group"
          aria-label="Suggested follow-ups"
        >
          {effectiveSuggestions.slice(0, 4).map((suggestion) => (
            <button
              key={suggestion}
              type="button"
              className={`${styles["chip"]} ${styles["chip--ghost"]}`}
              onClick={() => send(suggestion)}
            >
              {suggestion}
            </button>
          ))}
        </div>
      )}

      <form
        className={styles["composer"]}
        onSubmit={(event) => {
          event.preventDefault();
          submit();
        }}
      >
        <label htmlFor="queue-assistant-input" className="sr-only">
          Ask about this screen
        </label>
        <div className={styles["composer__row"]}>
          <textarea
            ref={textareaRef}
            id="queue-assistant-input"
            className={styles["composer__input"]}
            value={text}
            rows={1}
            maxLength={MAX_MESSAGE_LENGTH}
            enterKeyHint="send"
            disabled={pending > 0}
            placeholder="Ask about this screen"
            aria-describedby={
              text.length >= COUNT_FROM ? "queue-assistant-count" : undefined
            }
            onChange={(event) => setText(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter" && !event.shiftKey) {
                event.preventDefault();
                submit();
              }
            }}
          />
          <button
            type="submit"
            className={`${styles["chip"]} ${styles["chip--primary"]}`}
            disabled={pending > 0 || !text.trim()}
          >
            Send
          </button>
        </div>
        <div className={styles["composer__foot"]}>
          <p className={styles["warnings"]}>
            Answers can be wrong — check the queue screen.{" "}
            {aiConfigured && "Questions may go to Google Gemini. "}
            No email is sent.
          </p>
          {text.length >= COUNT_FROM && (
            <span id="queue-assistant-count" className={styles["count"]}>
              {text.length}/{MAX_MESSAGE_LENGTH}
            </span>
          )}
        </div>
        {formatEntrySummary(messages) && (
          <span className="sr-only">Conversation has {formatEntrySummary(messages)}</span>
        )}
      </form>
    </div>
  );
}