import type { AssistantContextScreen, AssistantScreen } from "./assistantTypes";

const PATH_SCREENS: Record<string, AssistantScreen> = {
  "/user-dashboard": "dashboard",
  "/join-queue": "join",
  "/queue-status": "status",
  "/notifications": "notifications",
  "/history": "history",
  "/profile": "profile",
  "/reports": "reports",
  "/admin-dashboard": "admin",
  "/queue-assistant": "assistant",
};

// The pathname never leaves the client: the server only receives the screen id.
export function screenFromPath(pathname: string): AssistantScreen {
  if (pathname.startsWith("/join-link/")) return "join_link";
  return PATH_SCREENS[pathname] ?? "other";
}

// The assistant page has no facts of its own, so it reuses the screen the person came from.
export function contextScreen(screen: AssistantScreen, last: AssistantContextScreen): AssistantContextScreen {
  return screen === "assistant" ? last : screen;
}

export const SCREEN_PATHS: Record<AssistantContextScreen, string> = {
  dashboard: "/user-dashboard",
  join: "/join-queue",
  status: "/queue-status",
  notifications: "/notifications",
  history: "/history",
  profile: "/profile",
  reports: "/reports",
  admin: "/admin-dashboard",
  join_link: "/join-queue",
  other: "/home",
};

export const SCREEN_LABELS: Record<AssistantContextScreen, string> = {
  dashboard: "Dashboard",
  join: "Join a queue",
  status: "Queue status",
  notifications: "Notifications",
  history: "History",
  profile: "Profile",
  reports: "Reports",
  admin: "Admin dashboard",
  join_link: "Join link",
  other: "SmartQueue",
};

// Moved from the old queue assistant so cards and the fallback reply share one vocabulary.
export const ENTRY_STATUS_LABELS: Record<string, string> = {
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

const SUGGESTIONS: Record<AssistantContextScreen, string[]> = {
  dashboard: ["What's happening?", "Which queue is shortest?", "How do I join?"],
  join: ["Which queue is shortest?", "How do I join?", "What do these waits mean?"],
  status: ["How long is my wait?", "Leave my queue", "Which queue is shortest?"],
  notifications: ["What did I miss?", "Mark all as read", "Which queue is shortest?"],
  history: ["Show my last visit", "How do I join again?", "Which queue is shortest?"],
  profile: ["What's on my profile?", "Which provider do I use?", "How do I join a queue?"],
  reports: ["Download a usage summary as CSV", "What do these metrics mean?", "Who is waiting now?"],
  admin: ["What needs approval?", "Download today's summary", "How full are my queues?"],
  join_link: ["What is this queue?", "How long is the wait?", "How do I join?"],
  other: ["What can you do?", "Which screen am I on?", "How do I join a queue?"],
};

export function defaultSuggestions(screen: AssistantContextScreen): string[] {
  return [...SUGGESTIONS[screen]];
}