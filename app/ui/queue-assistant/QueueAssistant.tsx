"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { apiRequest } from "@/app/lib/api";
import type { AssistantScreen } from "@/app/lib/server/queueAssistant";
import styles from "./queue-assistant.module.css";

type Reply = {
  answer: string;
  source: "ai" | "basic";
  link: { href: string; label: string } | null;
  screen: AssistantScreen | null;
};
type Exchange = { question: string; reply?: Reply; error?: string };

const SUGGESTIONS = [
  "What’s my queue status?",
  "How do I get started?",
  "Why can’t I join a queue?",
  "Where are my past visits?",
];

export default function QueueAssistant({ maxLength, aiConfigured }: {
  maxLength: number;
  aiConfigured: boolean;
}) {
  const [question, setQuestion] = useState("");
  const [history, setHistory] = useState<Exchange[]>([]);
  const [pending, setPending] = useState(false);
  const [screen, setScreen] = useState<AssistantScreen | null>(null);
  const transcript = useRef<HTMLOListElement>(null);

  useEffect(() => {
    if (transcript.current) transcript.current.scrollTop = transcript.current.scrollHeight;
  }, [history]);

  async function ask(text: string) {
    const trimmed = text.trim();
    if (!trimmed || pending) return;

    setPending(true);
    setHistory((previous) => [...previous, { question: trimmed }]);
    setQuestion("");
    const result = await apiRequest<Reply>("/api/me/queue-assistant", "POST", { question: trimmed, screen });
    if (result.ok && result.data) setScreen(result.data.screen);
    setHistory((previous) => [
      ...previous.slice(0, -1),
      result.ok && result.data
        ? { question: trimmed, reply: result.data }
        : { question: trimmed, error: result.message ?? "Couldn’t answer right now. Try again." },
    ]);
    setPending(false);
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void ask(question);
  }

  return (
    <section className={styles["queue-assistant"]} aria-labelledby="queue-assistant-title">
      <h1 id="queue-assistant-title">Queue assistant</h1>
      <p>Ask about your queue or get help finding your way around SmartQueue.</p>

      <div className={styles["queue-assistant__suggestions"]} aria-label="Suggested questions" role="group">
        {SUGGESTIONS.map((suggestion) => (
          <button key={suggestion} type="button" disabled={pending} onClick={() => void ask(suggestion)}>
            {suggestion}
          </button>
        ))}
      </div>

      <ol className={styles["queue-assistant__transcript"]} ref={transcript} role="log" aria-label="Queue conversation">
        {history.map(({ question, reply, error }, index) => (
          <li key={index}>
            <p className={styles["queue-assistant__question"]}>{question}</p>
            {reply && (
              <div className={styles["queue-assistant__reply"]}>
                <p>{reply.answer}</p>
                {reply.link && <Link href={reply.link.href}>{reply.link.label}</Link>}
                <small>{reply.source === "ai" ? "Question interpreted by Gemini." : "Answered using basic help."}</small>
              </div>
            )}
            {error && <p className={styles["queue-assistant__error"]}>{error}</p>}
          </li>
        ))}
      </ol>
      {pending && <p role="status">Checking your question…</p>}

      <form onSubmit={submit} className={styles["queue-assistant__form"]}>
        <label htmlFor="queue-question">Your question</label>
        <div className={styles["queue-assistant__composer"]}>
          <input
            id="queue-question"
            value={question}
            maxLength={maxLength}
            onChange={(event) => setQuestion(event.target.value)}
            enterKeyHint="send"
            autoComplete="off"
            aria-describedby={aiConfigured ? "queue-assistant-note" : undefined}
          />
          <button type="submit" disabled={!question.trim() || pending}>Send</button>
        </div>
        {aiConfigured && (
          <small id="queue-assistant-note">Questions may be sent to Google Gemini. Leave out personal information.</small>
        )}
      </form>
    </section>
  );
}
