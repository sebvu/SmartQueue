export const ASSISTANT_CONTEXT_SCREENS = [
  "dashboard", "join", "status", "notifications", "history",
  "profile", "reports", "admin", "join_link", "other",
] as const;
export type AssistantContextScreen = (typeof ASSISTANT_CONTEXT_SCREENS)[number];
export type AssistantScreen = AssistantContextScreen | "assistant";

export const REPORT_TYPES = ["summary", "queues", "users", "history"] as const;
export type AssistantReportType = (typeof REPORT_TYPES)[number];

export type AssistantEntryCard = {
  queueId: string; queueName: string; status: string;
  position: number | null; waitMinutes: number | null; almostReady: boolean;
};

export type AssistantBlock =
  | { kind: "status"; entries: AssistantEntryCard[] }
  | { kind: "queues"; items: { queueId: string; name: string; description: string; waitMinutes: number; length: number; isOpen: boolean; isFull: boolean }[] }
  | { kind: "notifications"; items: { id: string; message: string; type: "queue_update" | "status_change"; read: boolean; createdAt: string }[]; unreadCount: number }
  | { kind: "history"; items: { queueName: string; outcome: "served" | "left" | "removed"; endedAt: string }[] }
  | { kind: "approvals"; items: { entryId: string; queueId: string; personName: string; queueName: string; joinedAt: string }[] }
  | { kind: "reports"; items: { report: AssistantReportType; label: string; description: string }[] }
  | { kind: "profile"; name: string; role: string; provider: string; hasPhone: boolean }
  | { kind: "notice"; tone: "success" | "error" | "info"; text: string };

export type AssistantAction =
  | { type: "join"; queueId: string }
  | { type: "leave"; queueId: string }
  | { type: "mark_read_all" }
  | { type: "approve"; queueId: string; entryId: string }
  | { type: "decline"; queueId: string; entryId: string }
  | { type: "restore"; queueId: string; entryId: string; personName: string }
  | { type: "go"; screen: AssistantContextScreen }
  | { type: "download_report"; report: AssistantReportType; format: "csv" | "pdf" }
  | { type: "refresh" };

export type AssistantActionView = AssistantAction & {
  label: string;
  tone: "primary" | "ghost" | "danger";
};

export type AssistantReply = {
  reply: string;
  blocks: AssistantBlock[];
  actions: AssistantActionView[];
  suggestions: string[];
  source: "ai" | "basic" | "action";
  screen: AssistantContextScreen;
};

export type AssistantHistoryTurn = { role: "user" | "assistant"; text: string };

export type AssistantAsk = {
  kind: "ask";
  message: string;
  screen: AssistantContextScreen;
  queueId?: string;
  history?: AssistantHistoryTurn[];
};

export type AssistantActionRequest = {
  kind: "action";
  action: AssistantAction;
  screen: AssistantContextScreen;
  queueId?: string;
};

export type AssistantRequest = AssistantAsk | AssistantActionRequest;