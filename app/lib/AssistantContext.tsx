"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { usePathname } from "next/navigation";

import { apiRequest } from "./api";
import {
  contextScreen,
  defaultSuggestions,
  screenFromPath,
} from "./assistantScreens";
import { ASSISTANT_CONTEXT_SCREENS } from "./assistantTypes";
import type {
  AssistantAction,
  AssistantActionView,
  AssistantContextScreen,
  AssistantHistoryTurn,
  AssistantReply,
  AssistantScreen,
} from "./assistantTypes";
import { useSession } from "./SessionContext";

// The conversation survives navigation inside the signed-in app and a reload of the tab.
// Only the screen id and the turn text ever leave the browser.

const STORAGE_KEY = "sq_assistant";
const SCREEN_KEY = "sq_assistant_screen";
const MAX_STORED_MESSAGES = 40;
const MAX_HISTORY_TURNS = 8;
const MAX_MESSAGE_LENGTH = 500;
const MAX_SUGGESTIONS = 4;

export type AssistantMode = "floating" | "page";

export type AssistantMessage = {
  id: string;
  role: "user" | "assistant";
  text: string;
  question?: string;
  reply?: AssistantReply;
  action?: AssistantActionView;
  error?: boolean;
  retry?:
    | { kind: "ask"; message: string }
    | { kind: "action"; action: AssistantAction; actionView?: AssistantActionView };
  feedback?: "up" | "down";
};

type AssistantContextValue = {
  open: boolean;
  mode: AssistantMode;
  messages: AssistantMessage[];
  pending: number;
  suggestions: string[];
  nudge: string | number;
  aiConfigured: boolean;
  openPanel: (mode: AssistantMode) => void;
  closePanel: () => void;
  ask: (text: string) => Promise<void>;
  runAction: (action: AssistantAction, label: string, actionView?: AssistantActionView) => Promise<void>;
  retryLast: () => Promise<void>;
  sendFeedback: (messageId: string, helpful: boolean) => Promise<void>;
};

const AssistantContext = createContext<AssistantContextValue | null>(null);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

// Stored turns come from this provider, so a shallow check is enough; a corrupted
// entry is dropped rather than breaking the whole transcript.
function isStoredMessage(value: unknown): value is AssistantMessage {
  if (!isRecord(value)) return false;
  if (typeof value.id !== "string" || !value.id) return false;
  if (value.role !== "user" && value.role !== "assistant") return false;
  if (typeof value.text !== "string") return false;
  if (value.question !== undefined && typeof value.question !== "string") return false;
  if (value.error !== undefined && typeof value.error !== "boolean") return false;
  if (value.feedback !== undefined && value.feedback !== "up" && value.feedback !== "down") return false;
  if (value.reply !== undefined && !isRecord(value.reply)) return false;
  if (value.action !== undefined && !isRecord(value.action)) return false;
  if (value.retry !== undefined && !isRecord(value.retry)) return false;
  return true;
}

// Cap each turn so a long answer cannot push the request over the route's 500-char limit.
function recentHistory(messages: AssistantMessage[]): AssistantHistoryTurn[] {
  return messages
    .filter((message) => message.text.trim() && !message.error)
    .slice(-MAX_HISTORY_TURNS)
    .map((message) => ({
      role: message.role,
      text: message.text.slice(0, MAX_MESSAGE_LENGTH),
    }));
}

function isContextScreen(value: unknown): value is AssistantContextScreen {
  return (
    typeof value === "string" &&
    (ASSISTANT_CONTEXT_SCREENS as readonly string[]).includes(value)
  );
}

function newId(): string {
  return crypto.randomUUID();
}

export function AssistantProvider({
  aiConfigured,
  children,
}: {
  aiConfigured: boolean;
  children: ReactNode;
}) {
  const pathname = usePathname();
  const { session, refresh } = useSession();

  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<AssistantMode>("floating");
  const [messages, setMessages] = useState<AssistantMessage[]>([]);
  const [pending, setPending] = useState(0);
  const [suggestions, setSuggestions] = useState<string[]>(() =>
    defaultSuggestions(contextScreen(screenFromPath(pathname), "other"))
  );

  const mounted = useRef(true);
  const hydrated = useRef(false);
  const storageSnapshot = useRef<string | null | undefined>(undefined);
  const pathnameRef = useRef(pathname);
  const lastScreen = useRef<AssistantContextScreen>("other");
  const previousScreen = useRef<AssistantScreen | null>(null);
  const modeRef = useRef<AssistantMode>(mode);
  const pendingRef = useRef(0);
  const messagesRef = useRef<AssistantMessage[]>(messages);
  const sessionRef = useRef(session);
  const refreshRef = useRef(refresh);

  // Callbacks read these refs so they never run against a stale render.
  useEffect(() => {
    pathnameRef.current = pathname;
    modeRef.current = mode;
    sessionRef.current = session;
    refreshRef.current = refresh;
  });

  const commitMessages = useCallback(
    (update: (previous: AssistantMessage[]) => AssistantMessage[]) => {
      const next = update(messagesRef.current);
      messagesRef.current = next;
      setMessages(next);
    },
    []
  );

  const finishPending = useCallback(() => {
    pendingRef.current = Math.max(0, pendingRef.current - 1);
    setPending(pendingRef.current);
  }, []);

  const screenForRequest = useCallback(
    () => contextScreen(screenFromPath(pathnameRef.current), lastScreen.current),
    []
  );

  const rememberScreen = useCallback((screen: AssistantContextScreen) => {
    lastScreen.current = screen;
    try {
      sessionStorage.setItem(SCREEN_KEY, screen);
    } catch {
      // Storage can be unavailable; the ref still carries the screen.
    }
  }, []);

  // Hydrate once, then persist while open state or the transcript changes. The captured
  // raw value keeps StrictMode's second mount from finding an already-cleared storage.
  useEffect(() => {
    mounted.current = true;

    let storedScreen: string | null = null;
    try {
      storedScreen = sessionStorage.getItem(SCREEN_KEY);
    } catch {
      storedScreen = null;
    }
    if (isContextScreen(storedScreen)) lastScreen.current = storedScreen;

    let raw: string | null = storageSnapshot.current ?? null;
    if (storageSnapshot.current === undefined) {
      try {
        raw = sessionStorage.getItem(STORAGE_KEY);
      } catch {
        raw = null;
      }
      storageSnapshot.current = raw;
    }

    if (raw) {
      try {
        const parsed: unknown = JSON.parse(raw);
        if (isRecord(parsed)) {
          if (Array.isArray(parsed.messages)) {
            const stored = parsed.messages
              .filter(isStoredMessage)
              .filter((message) => message.role === "user" || message.text || message.reply || message.error)
              .slice(-MAX_STORED_MESSAGES);
            messagesRef.current = stored;
            setMessages(stored);
          }

          if (Array.isArray(parsed.suggestions)) {
            const stored = parsed.suggestions
              .filter((suggestion): suggestion is string => typeof suggestion === "string")
              .slice(0, MAX_SUGGESTIONS);
            const currentScreen = screenFromPath(pathnameRef.current);
            if (currentScreen !== "assistant" && stored.length) {
              setSuggestions(defaultSuggestions(currentScreen));
            } else if (stored.length) {
              setSuggestions(stored);
            }
          }

          const storedMode: AssistantMode = parsed.mode === "page" ? "page" : "floating";
          const onAssistant = screenFromPath(pathnameRef.current) === "assistant";
          const storeOpen = parsed.open === true && !(storedMode === "page" && !onAssistant);
          const nextMode: AssistantMode = storeOpen && storedMode === "page" ? "page" : "floating";

          modeRef.current = nextMode;
          setMode(nextMode);
          setOpen(storeOpen);
        }
      } catch {
        // Unreadable storage just starts an empty conversation.
      }
    }

    hydrated.current = true;

    return () => {
      mounted.current = false;
      try {
        sessionStorage.removeItem(STORAGE_KEY);
        sessionStorage.removeItem(SCREEN_KEY);
      } catch {
        // Storage can be unavailable; the conversation is still fine in memory.
      }
    };
  }, []);

  useEffect(() => {
    if (!hydrated.current) return;
    try {
      sessionStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          open,
          mode,
          messages: messages.slice(-MAX_STORED_MESSAGES),
          suggestions: suggestions.slice(0, MAX_SUGGESTIONS),
        })
      );
    } catch {
      // Ignore a full or unavailable storage.
    }
  }, [open, mode, messages, suggestions]);

  // A page-mode panel belongs to the assistant route: leaving it closes the panel.
  // Coming back opens the page again, and the last non-assistant screen stays the context.
  useEffect(() => {
    const screen = screenFromPath(pathname);

    if (screen === "assistant") {
      modeRef.current = "page";
      // eslint-disable-next-line react-hooks/set-state-in-effect -- the route owns page mode
      setMode("page");
      setOpen(true);
    } else {
      rememberScreen(screen);
      if (modeRef.current === "page") {
        modeRef.current = "floating";
        setMode("floating");
        setOpen(false);
      }
    }

    if (screen !== "assistant" && previousScreen.current !== screen) {
      setSuggestions(defaultSuggestions(screen));
    }
    previousScreen.current = screen;
  }, [pathname, rememberScreen]);

  const openPanel = useCallback((nextMode: AssistantMode) => {
    const screen = screenFromPath(pathnameRef.current);
    if (screen !== "assistant") rememberScreen(screen);
    modeRef.current = nextMode;
    setMode(nextMode);
    setOpen(true);
  }, [rememberScreen]);

  const closePanel = useCallback(() => setOpen(false), []);

  const beginTurn = useCallback(
    (userText: string, actionView?: AssistantActionView): string => {
      const assistantId = newId();
      const pair: AssistantMessage[] = [
        { id: newId(), role: "user", text: userText, ...(actionView ? { action: actionView } : {}) },
        { id: assistantId, role: "assistant", text: "" },
      ];
      commitMessages((previous) => [...previous, ...pair].slice(-MAX_STORED_MESSAGES));
      pendingRef.current += 1;
      setPending(pendingRef.current);
      return assistantId;
    },
    [commitMessages]
  );

  const settleReply = useCallback(
    (id: string, question: string, reply: AssistantReply) => {
      commitMessages((previous) =>
        previous.map((message) =>
          message.id === id
            ? { ...message, text: reply.reply, question, reply }
            : message
        )
      );
      setSuggestions(reply.suggestions.slice(0, MAX_SUGGESTIONS));
    },
    [commitMessages]
  );

  const settleError = useCallback(
    (
      id: string,
      text: string,
      retry:
        | { kind: "ask"; message: string }
        | { kind: "action"; action: AssistantAction; actionView?: AssistantActionView }
    ) => {
      commitMessages((previous) =>
        previous.map((message) =>
          message.id === id ? { ...message, text, error: true, retry } : message
        )
      );
    },
    [commitMessages]
  );

  const executeAsk = useCallback(
    async (text: string) => {
      const screen = screenForRequest();
      const history = recentHistory(messagesRef.current);
      const queueId = sessionRef.current.activeEntries[0]?.entry.queueId;
      const id = beginTurn(text);

      const result = await apiRequest<AssistantReply>("/api/me/queue-assistant", "POST", {
        kind: "ask",
        message: text,
        screen,
        queueId,
        history,
      });
      if (!mounted.current) return;
      finishPending();

      if (result.ok && result.data) {
        settleReply(id, text, result.data);
      } else {
        settleError(id, result.message ?? "The assistant could not answer. Try again.", {
          kind: "ask",
          message: text,
        });
      }
    },
    [beginTurn, finishPending, screenForRequest, settleError, settleReply]
  );

  const executeAction = useCallback(
    async (action: AssistantAction, label: string, actionView?: AssistantActionView) => {
      const screen = screenForRequest();
      const queueId = sessionRef.current.activeEntries[0]?.entry.queueId;
      const id = beginTurn(label, actionView);

      const result = await apiRequest<AssistantReply>("/api/me/queue-assistant", "POST", {
        kind: "action",
        action,
        screen,
        queueId,
      });
      if (!mounted.current) return;
      finishPending();

      if (result.ok && result.data) {
        if (mounted.current) {
          settleReply(id, label, result.data);
          await refreshRef.current();
          window.dispatchEvent(new CustomEvent("sq:assistant-data-changed"));
        }
      } else if (mounted.current) {
        settleError(id, result.message ?? "The action could not be completed. Try again.", {
          kind: "action",
          action,
          actionView,
        });
      }
    },
    [beginTurn, finishPending, screenForRequest, settleError, settleReply]
  );

  const ask = useCallback(
    async (raw: string) => {
      const text = raw.trim().slice(0, MAX_MESSAGE_LENGTH);
      if (!text || pendingRef.current > 0) return;
      await executeAsk(text);
    },
    [executeAsk]
  );

  const runAction = useCallback(
    async (action: AssistantAction, label: string, actionView?: AssistantActionView) => {
      if (pendingRef.current > 0) return;
      await executeAction(action, label.trim() || "Run action", actionView);
    },
    [executeAction]
  );

  // The failed turn already contains the retry payload, so drop it and its question and
  // run the same request again, which appends a fresh pair.
  const retryLast = useCallback(async () => {
    if (pendingRef.current > 0) return;

    const list = messagesRef.current;
    let index = -1;
    for (let i = list.length - 1; i >= 0; i -= 1) {
      if (list[i].role === "assistant" && list[i].error && list[i].retry) {
        index = i;
        break;
      }
    }
    if (index < 0) return;

    const failed = list[index];
    const retry = failed.retry;
    if (!retry) return;

    const removed = new Set([failed.id]);
    let question = "";
    for (let i = index - 1; i >= 0; i -= 1) {
      if (list[i].role === "user") {
        question = list[i].text;
        removed.add(list[i].id);
        break;
      }
    }

    commitMessages((previous) => previous.filter((message) => !removed.has(message.id)));

    if (retry.kind === "ask") {
      await executeAsk(retry.message);
    } else {
      await executeAction(retry.action, question || "Run action", retry.actionView);
    }
  }, [commitMessages, executeAction, executeAsk]);

  const sendFeedback = useCallback(
    async (messageId: string, helpful: boolean) => {
      const list = messagesRef.current;
      const index = list.findIndex((message) => message.id === messageId);
      if (index < 0) return;

      const message = list[index];
      if (!message.reply) return;

      let question = message.question ?? "";
      for (let i = index - 1; i >= 0; i -= 1) {
        if (list[i].role === "user" && list[i].text.trim()) {
          question = list[i].text;
          break;
        }
      }
      if (!question.trim()) return;

      // Optimistic: the mark stays even if the report cannot be sent.
      const direction = helpful ? "up" : "down";
      commitMessages((previous) =>
        previous.map((entry) =>
          entry.id === messageId ? { ...entry, feedback: direction } : entry
        )
      );

      await apiRequest("/api/me/queue-assistant/feedback", "POST", {
        question,
        answer: message.reply.reply,
        helpful,
        screen: message.reply.screen,
      });
    },
    [commitMessages]
  );

  const nudge: string | number = (() => {
    if (
      session.activeEntries.some(
        ({ entry }) => entry.status === "SERVING" || entry.status === "FIRST_IN_LINE"
      )
    ) {
      return "Your turn";
    }
    if (session.activeEntries.some(({ entry }) => entry.status === "PENDING_APPROVAL")) {
      return "Awaiting approval";
    }
    return session.unreadCount;
  })();

  const value = useMemo<AssistantContextValue>(
    () => ({
      open,
      mode,
      messages,
      pending,
      suggestions,
      nudge,
      aiConfigured,
      openPanel,
      closePanel,
      ask,
      runAction,
      retryLast,
      sendFeedback,
    }),
    [
      open,
      mode,
      messages,
      pending,
      suggestions,
      nudge,
      aiConfigured,
      openPanel,
      closePanel,
      ask,
      runAction,
      retryLast,
      sendFeedback,
    ]
  );

  return <AssistantContext.Provider value={value}>{children}</AssistantContext.Provider>;
}

export function useAssistant(): AssistantContextValue {
  const context = useContext(AssistantContext);
  if (!context) {
    throw new Error("useAssistant must be used inside an AssistantProvider");
  }
  return context;
}