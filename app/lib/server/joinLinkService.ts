import { randomBytes } from "node:crypto";
import { requireQueueAdmin } from "./access";
import { requireUser } from "./auth";
import { getDb } from "./db";
import { ApiError } from "./http";
import { joinQueue } from "./queueUserService";
import * as repo from "./repo";
import { generateId } from "./store";
import type { MyEntry } from "./myEntriesService";

// Join links (A1): staff share a link or QR code for one queue. Opening it lets a logged-in
// person join that queue. A link can stop after a number of joins or at a set time, or be revoked.
// A "use" is counted when someone actually joins through it.

export type LinkStatus = "ACTIVE" | "EXPIRED" | "USED_UP" | "REVOKED";

export type JoinLinkView = {
  linkId: string;
  token: string;
  path: string;
  createdAt: string;
  expiresAt: string | null;
  maxUses: number | null;
  useCount: number;
  status: LinkStatus;
};

export type JoinLinkInfo = {
  queueId: string;
  queueName: string;
  description: string;
  queueOpen: boolean;
  status: LinkStatus;
};

const MAX_USES_LIMIT = 10000;
const MAX_HOURS = 24 * 365;

export function linkStatus(link: repo.JoinLink, now: Date = new Date()): LinkStatus {
  if (link.revokedAt) return "REVOKED";
  if (link.expiresAt && Date.parse(link.expiresAt) <= now.getTime()) return "EXPIRED";
  if (link.maxUses !== null && link.useCount >= link.maxUses) return "USED_UP";
  return "ACTIVE";
}

function view(link: repo.JoinLink): JoinLinkView {
  return {
    linkId: link.linkId,
    token: link.token,
    path: `/join/${link.token}`,
    createdAt: link.createdAt,
    expiresAt: link.expiresAt,
    maxUses: link.maxUses,
    useCount: link.useCount,
    status: linkStatus(link),
  };
}

const STATUS_MESSAGES: Record<Exclude<LinkStatus, "ACTIVE">, string> = {
  EXPIRED: "This join link has expired.",
  USED_UP: "This join link has been used the maximum number of times.",
  REVOKED: "This join link was turned off.",
};

export async function listLinks(request: Request, queueId: string): Promise<JoinLinkView[]> {
  await requireQueueAdmin(request, queueId);
  return (await repo.listJoinLinks(queueId)).map(view);
}

export async function createLink(request: Request, queueId: string, body: unknown): Promise<JoinLinkView> {
  const { user } = await requireQueueAdmin(request, queueId);
  const input = (body ?? {}) as { maxUses?: unknown; expiresInHours?: unknown };
  const fields: Record<string, string> = {};

  let maxUses: number | null = null;
  if (input.maxUses !== undefined && input.maxUses !== null && input.maxUses !== "") {
    const n = Number(input.maxUses);
    if (!Number.isInteger(n) || n < 1 || n > MAX_USES_LIMIT) fields.maxUses = `Use a whole number from 1 to ${MAX_USES_LIMIT}.`;
    else maxUses = n;
  }
  let expiresAt: string | null = null;
  if (input.expiresInHours !== undefined && input.expiresInHours !== null && input.expiresInHours !== "") {
    const h = Number(input.expiresInHours);
    if (!Number.isFinite(h) || h <= 0 || h > MAX_HOURS) fields.expiresInHours = `Use a number of hours above 0 and up to ${MAX_HOURS}.`;
    else expiresAt = new Date(Date.now() + h * 3600 * 1000).toISOString();
  }
  if (Object.keys(fields).length > 0) throw new ApiError(400, "VALIDATION_ERROR", "Some fields are invalid.", fields);

  const link: repo.JoinLink = {
    linkId: generateId(),
    token: randomBytes(12).toString("base64url"),
    queueId,
    createdBy: user.userId,
    createdAt: new Date().toISOString(),
    expiresAt,
    maxUses,
    useCount: 0,
    revokedAt: null,
  };
  await repo.insertJoinLink(link);
  return view(link);
}

export async function revokeLink(request: Request, queueId: string, linkId: string): Promise<JoinLinkView> {
  await requireQueueAdmin(request, queueId);
  const link = await repo.findJoinLink(linkId);
  if (!link || link.queueId !== queueId) throw new ApiError(404, "NOT_FOUND", "Join link not found.");
  await repo.revokeJoinLink(linkId, new Date().toISOString());
  return view((await repo.findJoinLink(linkId))!);
}

async function findByToken(token: string): Promise<{ link: repo.JoinLink; queue: NonNullable<Awaited<ReturnType<typeof repo.findQueue>>> }> {
  const link = await repo.findJoinLinkByToken(token);
  const queue = link ? await repo.findQueue(link.queueId) : null;
  if (!link || !queue) throw new ApiError(404, "NOT_FOUND", "This join link does not exist.");
  return { link, queue };
}

// What the join page shows before the person confirms.
export async function getLinkInfo(request: Request, token: string): Promise<JoinLinkInfo> {
  await requireUser(request);
  const { link, queue } = await findByToken(token);
  return {
    queueId: queue.queueId,
    queueName: queue.name,
    description: queue.description,
    queueOpen: queue.isActive && queue.isOpen,
    status: linkStatus(link),
  };
}

// Joins the queue through the link. The use is counted and the person joins together:
// if joining fails (queue closed, full, already in it), the use is not counted.
export async function useLink(request: Request, token: string): Promise<MyEntry> {
  const user = await requireUser(request);
  const { link } = await findByToken(token);
  const status = linkStatus(link);
  if (status !== "ACTIVE") throw new ApiError(410, "LINK_" + status, STATUS_MESSAGES[status]);

  return getDb().transaction(async () => {
    if (!(await repo.countJoinLinkUse(link.linkId))) {
      throw new ApiError(410, "LINK_USED_UP", STATUS_MESSAGES.USED_UP);
    }
    return joinQueue(user.userId, link.queueId);
  });
}