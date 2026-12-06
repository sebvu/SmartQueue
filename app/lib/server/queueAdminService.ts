import { requireOrgOwner } from "./access";
import { ApiError } from "./http";
import * as repo from "./repo";
import { generateId } from "./store";
import type { Queue } from "./types";

// Owners manage who helps run each of their queues, and what each helper may do.
// Only the two line permissions are offered for now: serve the next person, and remove people.

export type QueueAdminView = {
  userId: string;
  name: string;
  email: string;
  canServeEntries: boolean;
  canRemoveEntries: boolean;
  canApproveEntries: boolean;
  canAssignRoles: boolean;
  canCreateRoles: boolean;
};

const PERMISSION_KEYS = ["canServeEntries", "canRemoveEntries", "canApproveEntries", "canAssignRoles", "canCreateRoles"] as const;
type LineChanges = Partial<Record<(typeof PERMISSION_KEYS)[number], boolean>>;

function view(admin: repo.QueueAdmin): QueueAdminView {
  return {
    userId: admin.userId,
    name: admin.name,
    email: admin.email,
    canServeEntries: admin.canServeEntries ?? true,
    canRemoveEntries: admin.canRemoveEntries ?? true,
    canApproveEntries: admin.canApproveEntries,
    canAssignRoles: admin.canAssignRoles,
    canCreateRoles: admin.canCreateRoles,
  };
}

async function findOne(queueId: string, userId: string): Promise<QueueAdminView | null> {
  const admin = (await repo.listQueueAdmins(queueId)).find((a) => a.userId === userId);
  return admin ? view(admin) : null;
}

// The queue must exist and the caller must own its organization.
export async function requireQueueOwner(request: Request, queueId: string): Promise<Queue> {
  const queue = await repo.findQueue(queueId);
  if (!queue) throw new ApiError(404, "NOT_FOUND", "Queue not found.");
  await requireOrgOwner(request, queue.orgId);
  return queue;
}

function readChanges(body: unknown, required: boolean): LineChanges {
  const input = (body ?? {}) as Record<string, unknown>;
  const fields: Record<string, string> = {};
  const changes: LineChanges = {};
  for (const key of PERMISSION_KEYS) {
    if (input[key] === undefined) continue;
    if (typeof input[key] !== "boolean") fields[key] = "Must be true or false.";
    else changes[key] = input[key] as boolean;
  }
  if (required && Object.keys(changes).length === 0 && Object.keys(fields).length === 0) {
    fields.canServeEntries = "Send at least one permission to change.";
  }
  if (Object.keys(fields).length > 0) throw new ApiError(400, "VALIDATION_ERROR", "Some fields are invalid.", fields);
  return changes;
}

export async function listAdmins(request: Request, queueId: string): Promise<QueueAdminView[]> {
  await requireQueueOwner(request, queueId);
  return (await repo.listQueueAdmins(queueId)).map(view);
}

export async function addAdmin(request: Request, queueId: string, body: unknown): Promise<QueueAdminView> {
  const queue = await requireQueueOwner(request, queueId);
  const email = (body as { email?: unknown } | null)?.email;
  if (typeof email !== "string" || email.trim() === "") {
    throw new ApiError(400, "VALIDATION_ERROR", "Some fields are invalid.", { email: "Enter the person's email." });
  }
  const changes = readChanges(body, false);
  const user = await repo.findUserByEmail(email.trim().toLowerCase());
  if (!user) throw new ApiError(404, "NOT_FOUND", "No account uses that email.");
  if ((await repo.findOrganization(queue.orgId))?.ownerId === user.userId) {
    throw new ApiError(400, "VALIDATION_ERROR", "The owner already manages every queue.", { email: "That is the owner." });
  }
  if (await repo.findAdminPermission(user.userId, queueId)) {
    throw new ApiError(409, "CONFLICT", "That person is already an admin of this queue.");
  }
  await repo.insertAdminPermission({
    permissionId: generateId(),
    userId: user.userId,
    queueId,
    canApproveEntries: changes.canApproveEntries ?? true,
    canAssignRoles: (changes.canAssignRoles ?? true) || (changes.canCreateRoles ?? false),
    canCreateRoles: changes.canCreateRoles ?? false,
    canCreateLinks: false,
    canOverrideMessages: false,
    canServeEntries: changes.canServeEntries ?? true,
    canRemoveEntries: changes.canRemoveEntries ?? true,
  });
  return (await findOne(queueId, user.userId))!;
}

export async function updateAdmin(
  request: Request,
  queueId: string,
  userId: string,
  body: unknown
): Promise<QueueAdminView> {
  await requireQueueOwner(request, queueId);
  const changes = readChanges(body, true);
  if (!(await repo.updateAdminLinePermissions(userId, queueId, changes))) {
    throw new ApiError(404, "NOT_FOUND", "That person is not an admin of this queue.");
  }
  return (await findOne(queueId, userId))!;
}

export async function removeAdmin(request: Request, queueId: string, userId: string): Promise<{ removed: true }> {
  await requireQueueOwner(request, queueId);
  if (!(await repo.deleteAdminPermission(userId, queueId))) {
    throw new ApiError(404, "NOT_FOUND", "That person is not an admin of this queue.");
  }
  return { removed: true };
}