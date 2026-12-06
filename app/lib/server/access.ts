import { requireUser } from "./auth";
import { ApiError } from "./http";
import * as repo from "./repo";
import type { AdminPermission, Organization, Queue, User } from "./types";

// Roles for a specific queue are worked out from the data (the account-level role, USER or ADMIN, is stored in user_credentials):
//   OWNER = owns the organization the queue belongs to (has every admin ability)
//   ADMIN = has an admin_permissions row for that queue
//   USER  = everyone else

export type QueueRole = "OWNER" | "ADMIN" | "USER";

export async function getQueueRole(userId: string, queueId: string): Promise<QueueRole> {
  const queue = await repo.findQueue(queueId);
  if (!queue) return "USER";
  const organization = await repo.findOrganization(queue.orgId);
  if (organization && organization.ownerId === userId) return "OWNER";
  if (await repo.hasAdminPermission(userId, queueId)) return "ADMIN";
  return "USER";
}

export async function getOwnedOrgIds(userId: string): Promise<string[]> {
  return repo.listOwnedOrgIds(userId);
}

export async function getAdminQueueIds(userId: string): Promise<string[]> {
  return repo.listAdminQueueIds(userId);
}

// For endpoints only an owner or admin of this queue may use (view the queue, serve next, remove a user).
export async function requireQueueAdmin(
  request: Request,
  queueId: string
): Promise<{ user: User; queue: Queue; role: "OWNER" | "ADMIN" }> {
  const user = await requireUser(request);
  const queue = await repo.findQueue(queueId);
  if (!queue) throw new ApiError(404, "NOT_FOUND", "Queue not found.");
  const role = await getQueueRole(user.userId, queueId);
  if (role === "USER") {
    throw new ApiError(403, "FORBIDDEN", "You do not have permission to manage this queue.");
  }
  return { user, queue, role };
}

// For endpoints only the organization's owner may use (create queues, change settings).
export async function requireOrgOwner(
  request: Request,
  orgId: string
): Promise<{ user: User; organization: Organization }> {
  const user = await requireUser(request);
  const organization = await repo.findOrganization(orgId);
  if (!organization) throw new ApiError(404, "NOT_FOUND", "Organization not found.");
  if (organization.ownerId !== user.userId) {
    throw new ApiError(403, "FORBIDDEN", "Only the organization owner can do this.");
  }
  return { user, organization };
}

export type LineAction = "serve" | "remove" | "approve" | "assignRoles" | "createRoles";

const LINE_ACTIONS: Record<LineAction, { flag: keyof AdminPermission; what: string }> = {
  serve: { flag: "canServeEntries", what: "serve people in" },
  remove: { flag: "canRemoveEntries", what: "remove people from" },
  approve: { flag: "canApproveEntries", what: "approve people for" },
  assignRoles: { flag: "canAssignRoles", what: "set priorities in" },
  createRoles: { flag: "canCreateRoles", what: "manage priority roles for" },
};

// For staff actions on one queue. The owner may always do them; an admin of the queue
// may only if the owner has allowed that action for that queue.
export async function requireLinePermission(
  request: Request,
  queueId: string,
  action: LineAction
): Promise<{ user: User; queue: Queue; role: "OWNER" | "ADMIN" }> {
  const result = await requireQueueAdmin(request, queueId);
  if (result.role === "OWNER") return result;
  const permission = await repo.findAdminPermission(result.user.userId, queueId);
  const { flag, what } = LINE_ACTIONS[action];
  if (!permission || !permission[flag]) {
    throw new ApiError(403, "FORBIDDEN", `You do not have permission to ${what} this queue.`);
  }
  return result;
}