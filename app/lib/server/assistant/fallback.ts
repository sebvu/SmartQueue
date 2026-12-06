import type { AssistantContextScreen, AssistantReportType } from "@/app/lib/assistantTypes";
import { defaultSuggestions, ENTRY_STATUS_LABELS } from "@/app/lib/assistantScreens";
import type { AssistantContext } from "./context";
import type { ModelAction, ModelBlockKind, ModelTurn } from "./modelTypes";

// The provider-free path. It only repeats facts already in the context and returns an action
// only for an imperative; questions show cards whose own buttons do the work.

type EntryCard = AssistantContext["activeEntries"][number];

const SCREEN_FOLLOW_UP =
  /\b(what now|what (?:do|should) i (?:do|click)|how (?:do|should) i use (?:it|this)|what (?:does|is) this)\b/i;

const SCREEN_BLOCKS: Record<AssistantContextScreen, ModelBlockKind | "help"> = {
  dashboard: "status",
  join: "queues",
  status: "status",
  notifications: "notifications",
  history: "history",
  profile: "profile",
  reports: "reports",
  admin: "approvals",
  join_link: "queues",
  other: "help",
};

function reply(reply: string, blocks: ModelBlockKind[], context: AssistantContext, actions: ModelAction[] = []): ModelTurn {
  return { reply, blocks, actions, suggestions: defaultSuggestions(context.screen) };
}

function waitText(minutes: number | null): string {
  if (minutes === null) return "a wait estimate is not available yet";
  return `about ${minutes} ${minutes === 1 ? "minute" : "minutes"}`;
}

function sentence(entry: EntryCard): string {
  if (entry.status === "SERVING") return `${entry.queueName}: It's your turn now.`;
  const label = ENTRY_STATUS_LABELS[entry.status] ?? entry.status.toLowerCase();
  const spot = entry.position === null ? "your position is not available yet" : `#${entry.position}`;
  return `${entry.queueName}: you are ${label}, ${spot}, ${waitText(entry.waitMinutes)}.`;
}

function status(context: AssistantContext): ModelTurn {
  if (!context.activeEntries.length) {
    return reply("You are not in a queue right now.", ["status"], context);
  }

  const primary = context.entry ?? context.activeEntries[0];
  const rest = context.activeEntries.filter((entry) => entry.queueId !== primary.queueId);
  const head = sentence(primary);
  if (!rest.length) return reply(head, ["status"], context);

  return reply(
    `${head} You are also waiting in ${rest.length} more ${rest.length === 1 ? "queue" : "queues"}.`,
    ["status"],
    context
  );
}

function availableQueues(context: AssistantContext) {
  return context.openQueues.filter((queue) => queue.isOpen && !queue.isFull);
}

function shortest(queueList: AssistantContext["openQueues"]) {
  return queueList.reduce((best, queue) => (queue.waitMinutes < best.waitMinutes ? queue : best));
}

function queues(context: AssistantContext): ModelTurn {
  const available = availableQueues(context);
  if (!available.length) {
    return reply("No queue is open for joining right now.", ["queues"], context);
  }

  const quickest = shortest(available);
  return reply(
    `The shortest wait is ${quickest.name}, ${waitText(quickest.waitMinutes)}. ${available.length} ${available.length === 1 ? "queue is" : "queues are"} open.`,
    ["queues"],
    context
  );
}

function join(context: AssistantContext): ModelTurn {
  const available = availableQueues(context);
  if (!available.length) {
    return reply("No queue is open for joining right now.", ["queues"], context);
  }

  const joined = new Set(context.activeEntries.map((entry) => entry.queueId));
  if (context.entry) joined.add(context.entry.queueId);
  const candidates = available.filter((queue) => !joined.has(queue.queueId));
  if (!candidates.length) {
    return reply("You are already in every available queue.", ["status"], context);
  }

  const target = shortest(candidates);
  return reply(
    `Joining ${target.name}, ${waitText(target.waitMinutes)}.`,
    ["queues"],
    context,
    [{ type: "join", queueIndex: target.index }]
  );
}

function leave(context: AssistantContext): ModelTurn {
  const entry = context.entry;
  if (!entry) return reply("You are not in a queue right now.", ["status"], context);

  const queueIndex = context.openQueues.findIndex((queue) => queue.queueId === entry.queueId);
  if (queueIndex === -1) {
    return reply("Your queue is not in the current list. Open Queue status to leave it.", ["status"], context);
  }

  return reply(`Leaving ${entry.queueName} now.`, ["status"], context, [{ type: "leave", queueIndex }]);
}

function notifications(context: AssistantContext): ModelTurn {
  const unread = context.unreadCount;
  return reply(
    unread
      ? `You have ${unread} unread ${unread === 1 ? "notification" : "notifications"}.`
      : "You have no unread notifications.",
    ["notifications"],
    context
  );
}

function markRead(context: AssistantContext): ModelTurn {
  return reply(
    context.unreadCount ? "Marking all notifications as read." : "Nothing is unread.",
    ["notifications"],
    context,
    [{ type: "mark_read_all" }]
  );
}

function history(context: AssistantContext): ModelTurn {
  const last = context.history[0];
  if (!last) return reply("You have no past visits yet.", ["history"], context);
  return reply(
    `Your last visit was ${last.queueName}, ${last.outcome.toLowerCase()} on ${last.endedAt.slice(0, 10)}.`,
    ["history"],
    context
  );
}

function profile(context: AssistantContext): ModelTurn {
  return reply(
    `You are ${context.user.name}, signed in with ${context.user.provider} as ${context.user.role}.`,
    ["profile"],
    context
  );
}

function reports(context: AssistantContext): ModelTurn {
  if (!context.canReport) {
    return reply(
      "Reports is available to queue admins and organization owners. Ask an owner for access if you need it.",
      ["reports"],
      context
    );
  }
  return reply(
    "Reports can cover a usage summary, queues, users, or visit history. Ask me to download one, or pick a card below.",
    ["reports"],
    context
  );
}

function approvals(context: AssistantContext): ModelTurn {
  if (!context.canManage) {
    return reply(
      "Approvals are for queue owners and admins. Ask an owner for access if you need to approve people.",
      ["approvals"],
      context
    );
  }
  const first = context.approvals[0];
  if (!first) return reply("There are no pending approvals.", ["approvals"], context);
  return reply(
    `${context.approvals.length} ${context.approvals.length === 1 ? "person is" : "people are"} waiting for approval, starting with ${first.personName} in ${first.queueName}.`,
    ["approvals"],
    context
  );
}

function approvalTarget(message: string, context: AssistantContext) {
  if (/\b(first|oldest)\b/i.test(message)) return context.approvals[0];

  const lower = message.toLowerCase();
  return context.approvals.find((approval) => {
    const name = approval.personName.toLowerCase();
    const [given] = name.split(" ");
    return lower.includes(name) || (given.length > 1 && lower.includes(given));
  });
}

function decide(message: string, context: AssistantContext): ModelTurn {
  if (!context.canManage) return approvals(context);

  const verb = /\b(approve|decline)\b/i.exec(message)![1].toLowerCase() as "approve" | "decline";
  const target = approvalTarget(message, context);

  if (!target) {
    if (!context.approvals.length) return reply("There are no pending approvals.", ["approvals"], context);
    return reply(
      `I could not match that name. ${context.approvals.length} pending ${context.approvals.length === 1 ? "approval is" : "approvals are"} listed below.`,
      ["approvals"],
      context
    );
  }

  return reply(
    `${verb === "approve" ? "Approving" : "Declining"} ${target.personName} for ${target.queueName}.`,
    ["approvals"],
    context,
    [{ type: verb, approvalIndex: target.index }]
  );
}

const DOWNLOAD = /\bdownload\b.*\b(csv|pdf|report|summary)\b/i;

function reportType(message: string): AssistantReportType {
  const lower = message.toLowerCase();
  if (/\bhistory\b/.test(lower)) return "history";
  if (/\busers?\b/.test(lower)) return "users";
  if (/\bqueues?\b/.test(lower)) return "queues";
  return "summary";
}

function download(message: string, context: AssistantContext): ModelTurn {
  if (!context.canReport) return reports(context);

  const report = reportType(message);
  const format = /\bpdf\b/i.test(message) ? "pdf" : "csv";
  return reply(
    `Preparing the ${report} report as ${format.toUpperCase()}.`,
    ["reports"],
    context,
    [{ type: "download_report", report, format }]
  );
}

function help(context: AssistantContext): ModelTurn {
  return reply(
    "I can help you join or leave a queue, check your status, read alerts, see past visits, view your profile, or use reports. Which screen are you on?",
    context.activeEntries.length ? ["status"] : ["status", "queues"],
    context
  );
}

function screenFollowUp(context: AssistantContext): ModelTurn {
  const block = SCREEN_BLOCKS[context.screen];
  if (block === "help") return help(context);
  if (block === "approvals") return approvals(context);
  if (block === "status") return status(context);
  if (block === "queues") return queues(context);
  if (block === "notifications") return notifications(context);
  if (block === "history") return history(context);
  if (block === "profile") return profile(context);
  return reports(context);
}

export function fallbackTurn(message: string, context: AssistantContext): ModelTurn {
  const text = message.trim();

  if (SCREEN_FOLLOW_UP.test(text)) return screenFollowUp(context);
  if (/^(please )?join\b/i.test(text) || /\bjoin (?:the )?(?:shortest|any)\b/i.test(text)) return join(context);
  if (/\b(leave|cancel|exit)\b/i.test(text)) {
    const imperative =
      /^(please )?(leave|cancel|exit)\b/i.test(text) || /\bleave (my|the) queue\b/i.test(text);
    if (imperative) return leave(context);
    if (context.entry) {
      return reply(`You can leave ${context.entry.queueName} from Queue status.`, ["status"], context);
    }
    return status(context);
  }
  if (/\bmark (all|them)? ?(as )?read\b|\bclear (my )?(unread|alerts)\b/i.test(text)) return markRead(context);
  if (/^(please )?(approve|decline)\b/i.test(text) && approvalTarget(text, context)) {
    return decide(text, context);
  }
  if (DOWNLOAD.test(text)) return download(text, context);

  if (/\b(status|position|spot|place|people ahead|where am i|in line|my queue|my turn|serv\w*|up yet|how long|wait|minutes|eta)\b/i.test(text)) {
    return status(context);
  }
  if (/\b(queues?|join\w*|shortest|where can i go|services?|browse)\b/i.test(text)) return queues(context);
  if (/\b(notif\w*|alert\w*|miss(?:ed)?)\b/i.test(text)) return notifications(context);
  if (/\b(history|last visits?|past visits?|old visits?|previous (?:queues?|visits?))\b/i.test(text)) return history(context);
  if (/\b(profile|account|sign out|log out|provider)\b/i.test(text)) return profile(context);
  if (/\b(reports?|metrics|usage|export)\b/i.test(text)) return reports(context);
  if (/\b(approv\w*|pending|needs? approval)\b/i.test(text)) return approvals(context);

  return help(context);
}