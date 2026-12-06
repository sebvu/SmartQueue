import { getMyCurrentEntries, type MyEntry } from "./myEntriesService";
import { reportableQueues } from "./reportService";
import type { EntryStatus, User } from "./types";

const QUEUE_PAGES = {
  queues: { href: "/join-queue", label: "Browse queues" },
  status: { href: "/queue-status", label: "Open Queue status" },
  alerts: { href: "/notifications", label: "Open Notifications" },
  history: { href: "/history", label: "Open History" },
  profile: { href: "/profile", label: "Open Profile" },
  reports: { href: "/reports", label: "Open Reports" },
};

export const ASSISTANT_SCREENS = ["join", "refresh_status", "notifications", "history", "profile", "reports"] as const;
export type AssistantScreen = (typeof ASSISTANT_SCREENS)[number];

const HELP = {
  start: {
    answer: "Start in Join queue. Choose a service to see its estimated wait and how many people are in line. After you join, track your spot in Queue status and check Notifications for turn alerts.",
    link: QUEUE_PAGES.queues,
  },
  join: {
    answer: "Open Join queue, pick an open service from the list, then select Join queue.",
    link: QUEUE_PAGES.queues,
  },
  join_trouble: {
    answer: "Pick a service first. If it’s closed or full, try another open service or check back later. If you’re already in a queue, leave it before joining another. If you see an error, share what it says without including personal details.",
    link: QUEUE_PAGES.queues,
  },
  leave: {
    answer: "Open Queue status and select Leave queue. You’ll give up your spot and can join another queue.",
    link: QUEUE_PAGES.status,
  },
  refresh_status: {
    answer: "Open Queue status and select Refresh queue status. If your visit has already ended, look for it in History.",
    link: QUEUE_PAGES.status,
  },
  notifications: {
    answer: "Open Notifications to see your queue alerts, including when it’s your turn. Use Unread to filter the list, or select Mark all as read to clear the unread count.",
    link: QUEUE_PAGES.alerts,
  },
  history: {
    answer: "Open History to see past queue visits and how they ended. For a queue you’re still in, use Queue status.",
    link: QUEUE_PAGES.history,
  },
  profile: {
    answer: "Open Profile to see your username, email, phone, and preferences. To sign out on this device, select Log out in the Session section.",
    link: QUEUE_PAGES.profile,
  },
  reports: {
    answer: "On Reports, choose a report type such as Usage summary or Visit history. Use Queue, Joined from, and Joined to to narrow it down. The results update when you change a filter. To save a copy, choose Download CSV or Download PDF.",
    link: QUEUE_PAGES.reports,
  },
  report_download: {
    answer: "Choose a report type and any queue or date filters, then wait for the results to load. Select Download PDF for a shareable document or Download CSV to open the data in a spreadsheet. If the download is disabled, check that Joined to is on or after Joined from.",
    link: QUEUE_PAGES.reports,
  },
  other: {
    answer: "Tell me which screen you’re on and what you’re trying to do. I can help you join or leave a queue, check your status, find alerts or past visits, view your profile, or use Reports.",
    link: null,
  },
};

type QueueIntent = "status" | "position" | "wait";
type Intent = QueueIntent | keyof typeof HELP;

const INTENT_GUIDE = {
  status: "current queue status or whether it is the user's turn",
  position: "current spot or number in line",
  wait: "current estimated wait",
  start: "general help getting started or finding services",
  join: "steps to join a queue",
  join_trouble: "unable to join, disabled join button, or queue is closed or full",
  leave: "steps to leave a queue or switch queues",
  refresh_status: "how to view or refresh the status screen or fix a stale position",
  notifications: "where alerts are or how to manage unread alerts",
  history: "where to find past or finished queue visits",
  profile: "where to view account details or log out",
  reports: "how to use Reports, what report filters do, or says they are on the Reports screen",
  report_download: "how to save or export a report as a PDF or CSV",
  other: "unrelated, unsupported, unclear, or about another person's queue",
} satisfies Record<Intent, string>;
const INTENTS = Object.keys(INTENT_GUIDE) as Intent[];

const STATUS_LABELS: Record<EntryStatus, string> = {
  WAITING: "waiting in line",
  FIRST_IN_LINE: "next in line",
  SERVING: "being served now",
  PENDING_APPROVAL: "waiting for approval",
  WAITLISTED: "on the waitlist",
  VERIFIED: "verified",
  COMPLETED: "finished",
  CANCELLED: "no longer waiting",
  REMOVED: "no longer in line",
};

function matchQuestion(question: string, screen?: AssistantScreen): Intent {
  const mentionsReports = /\breports?\b/i.test(question);
  if ((mentionsReports || screen === "reports") && /\b(download|export|save|pdf|csv)\b/i.test(question)) {
    return "report_download";
  }
  if (mentionsReports) return "reports";
  if (/\b(history|past visits?|old visits?|previous (?:queues?|visits?))\b/i.test(question)) return "history";
  if (/\b(profile|account details|sign out|log out)\b/i.test(question)) return "profile";
  if (/\b(notif\w*|alert\w*)\b/i.test(question)) return "notifications";
  if (/\b(refresh|stale|not updating|isn.t updating)\b/i.test(question)) return "refresh_status";
  if (/\b(closed|full|(?:can['’]t|cannot)(?: i)? join|unable to join|join button)\b/i.test(question)) return "join_trouble";
  if (/\b(get started|start here|use (?:this|the) app|find services|browse queues|new here)\b/i.test(question)) return "start";
  if (/\b(leave|cancel|exit|switch queues?)\b/i.test(question)) return "leave";
  if (/\b(how (?:can|do|to) (?:i )?join|where (?:can|do) i join)\b/i.test(question)) return "join";
  if (/\b(?:i am|i['’]m) on (?:the )?join queue\b/i.test(question)) return "join";
  if (/\b(?:i am|i['’]m) on (?:the )?queue status\b/i.test(question)) return "refresh_status";
  if (/\b(position|spot|place|people ahead|where am i)\b/i.test(question)) return "position";
  if (/\b(how long|wait time|estimated wait|minutes|eta)\b/i.test(question)) return "wait";
  if (/\b(status|in (?:a|the) queue|in line|my queue|my turn|serv(?:e|ed|ing)|up yet)\b/i.test(question)) return "status";
  if (screen && /\b(what now|what (?:do|should) i (?:do|click)|how (?:do|should) i use (?:it|this)|what (?:does|is) this)\b/i.test(question)) {
    return screen;
  }
  return "other";
}

type ModelResponse = {
  candidates?: { finishReason?: string; content?: { parts?: { text?: string; thought?: boolean }[] } }[];
};

async function classifyWithGemini(question: string, screen?: AssistantScreen): Promise<Intent | undefined> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) return;

  try {
    // Gemini sees the question and, when known, a screen label. Queue records stay local.
    const model = process.env.GEMINI_MODEL?.trim() || "gemini-3.1-flash-lite";
    const endpoint = "https://generativelanguage.googleapis.com/v1beta/models/"
      + encodeURIComponent(model) + ":generateContent";
    const response = await fetch(endpoint, {
      method: "POST",
      headers: { "x-goog-api-key": apiKey, "Content-Type": "application/json" },
      body: JSON.stringify({
        systemInstruction: { parts: [{
          text: "Classify the SmartQueue question. Return exactly one lowercase label from this guide. "
            + "Use the last screen only to resolve follow-up questions. "
            + JSON.stringify(INTENT_GUIDE)
            + (screen ? " Last screen: " + screen + "." : ""),
        }] },
        contents: [{ role: "user", parts: [{ text: question }] }],
        generationConfig: { temperature: 0, maxOutputTokens: 128 },
      }),
      signal: AbortSignal.timeout(6000),
    });
    if (!response.ok) return;
    const result = (await response.json()) as ModelResponse;
    const candidate = result.candidates?.[0];
    if (candidate?.finishReason !== "STOP") return;
    const answer = candidate.content?.parts
      ?.filter((part) => !part.thought)
      .map((part) => part.text)
      .join("")
      .trim()
      .toLowerCase();
    return INTENTS.find((intent) => intent === answer);
  } catch {
    // Basic help remains available if the provider times out or returns invalid data.
    return undefined;
  }
}

function describeEntry({ entry, queue, position, estimatedWaitMinutes }: MyEntry, intent: QueueIntent): string {
  const name = (queue?.name ?? "Your queue") + ": ";
  if (entry.status === "SERVING") return name + "It’s your turn now.";

  const status = "You’re " + STATUS_LABELS[entry.status] + ".";
  const spot = position === null ? "Your position isn’t available yet." : "You’re #" + position + " in line.";
  const isInLine = entry.status === "WAITING" || entry.status === "FIRST_IN_LINE";
  const wait = !isInLine || estimatedWaitMinutes === null
    ? "A wait estimate isn’t available yet."
    : "Estimated wait: " + estimatedWaitMinutes + (estimatedWaitMinutes === 1 ? " minute." : " minutes.");

  if (intent === "position") return name + spot;
  if (intent === "wait") return name + wait;
  return name + [status, position !== null && spot, isInLine && wait].filter(Boolean).join(" ");
}

function screenForIntent(intent: Intent): AssistantScreen | null {
  if (intent === "report_download") return "reports";
  if (intent === "start" || intent === "join_trouble") return "join";
  if (intent === "leave" || intent === "status" || intent === "position" || intent === "wait") return "refresh_status";
  return ASSISTANT_SCREENS.find((screen) => screen === intent) ?? null;
}

export async function answerQueueQuestion(user: User, question: string, previousScreen?: AssistantScreen) {
  const basicIntent = matchQuestion(question, previousScreen);
  const modelIntent = await classifyWithGemini(question, previousScreen);
  const intent = modelIntent && modelIntent !== "other" ? modelIntent : basicIntent;
  const source = modelIntent === intent ? "ai" : "basic";
  const screen = screenForIntent(intent) ?? previousScreen ?? null;

  if (intent === "status" || intent === "position" || intent === "wait") {
    const entries = await getMyCurrentEntries(user.userId);
    const answer = entries.length
      ? entries.map((entry) => describeEntry(entry, intent)).join("\n")
      : "You’re not currently in a queue. Open Join queue to choose a service.";
    const link = entries.length ? QUEUE_PAGES.status : QUEUE_PAGES.queues;
    return { answer, source, link, screen };
  }

  if ((intent === "reports" || intent === "report_download") && user.role !== "ADMIN" && !(await reportableQueues(user)).length) {
    return { answer: "Reports is available to queue admins and organization owners. Ask an owner for access if you need to use it.", source, link: null, screen };
  }
  return { ...HELP[intent], source, screen };
}
