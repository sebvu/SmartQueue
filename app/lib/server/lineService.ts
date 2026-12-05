import { requireLinePermission, requireQueueAdmin } from "./access";
import { ApiError } from "./http";
import { addNotification } from "./notificationService";
import * as repo from "./repo";
import { generateId } from "./store";
import type { CustomRole, QueueEntry } from "./types";

// Staff tools for the people in one queue: approving people who asked to join,
// and priority roles (e.g. "Has Appointment", weight 8) that move people up the line.
// The line order itself (highest role weight first, then who joined first) lives in db.ts.

const ROLE_STATUSES = new Set(["PENDING_APPROVAL", "WAITING", "FIRST_IN_LINE"]);

function entryIn(queueId: string, entryId: string): QueueEntry {
  const entry = repo.findEntry(entryId);
  if (!entry || entry.queueId !== queueId) throw new ApiError(404, "NOT_FOUND", "That person is not in this queue.");
  return entry;
}

// ---------------------------------------------------------------- approval

export function decideApproval(request: Request, queueId: string, entryId: string, body: unknown): QueueEntry {
  const { queue } = requireLinePermission(request, queueId, "approve");
  const approve = (body as { approve?: unknown } | null)?.approve;
  if (typeof approve !== "boolean") {
    throw new ApiError(400, "VALIDATION_ERROR", "Some fields are invalid.", { approve: "Must be true or false." });
  }
  const entry = entryIn(queueId, entryId);
  if (entry.status !== "PENDING_APPROVAL") throw new ApiError(409, "NOT_PENDING", "That request was already handled.");

  if (approve) {
    repo.setEntryStatus(entryId, "WAITING");
    const position = repo.getEntryPosition(entryId);
    addNotification(entry.userId, entryId, "STATUS_CHANGE", `You were approved for ${queue.name}. Your position is ${position}.`);
  } else {
    repo.setEntryStatus(entryId, "REMOVED", new Date().toISOString());
    addNotification(entry.userId, entryId, "STATUS_CHANGE", `Your request to join ${queue.name} was declined.`);
  }
  return repo.findEntry(entryId)!;
}

// ---------------------------------------------------------------- priority roles

function readRole(body: unknown, partial: boolean): { name?: string; priorityWeight?: number } {
  const input = (body ?? {}) as { name?: unknown; priorityWeight?: unknown };
  const fields: Record<string, string> = {};
  const out: { name?: string; priorityWeight?: number } = {};
  if (input.name !== undefined || !partial) {
    const name = typeof input.name === "string" ? input.name.trim() : "";
    if (name.length < 1 || name.length > 100) fields.name = "Enter a name of 1 to 100 characters.";
    else out.name = name;
  }
  if (input.priorityWeight !== undefined || !partial) {
    const w = Number(input.priorityWeight);
    if (!Number.isInteger(w) || w < 0 || w > 100) fields.priorityWeight = "Use a whole number from 0 to 100.";
    else out.priorityWeight = w;
  }
  if (partial && Object.keys(out).length === 0 && Object.keys(fields).length === 0) {
    fields.name = "Send a name or a priorityWeight.";
  }
  if (Object.keys(fields).length > 0) throw new ApiError(400, "VALIDATION_ERROR", "Some fields are invalid.", fields);
  return out;
}

function roleIn(queueId: string, roleId: string): CustomRole {
  const role = repo.findCustomRole(roleId);
  if (!role || role.queueId !== queueId) throw new ApiError(404, "NOT_FOUND", "Role not found.");
  return role;
}

// Any staff member of the queue can see its roles (to pick one for a person).
export function listRoles(request: Request, queueId: string): CustomRole[] {
  requireQueueAdmin(request, queueId);
  return repo.listCustomRoles(queueId);
}

export function createRole(request: Request, queueId: string, body: unknown): CustomRole {
  requireLinePermission(request, queueId, "createRoles");
  const { name, priorityWeight } = readRole(body, false);
  if (repo.listCustomRoles(queueId).some((r) => r.name.toLowerCase() === name!.toLowerCase())) {
    throw new ApiError(409, "CONFLICT", "This queue already has a role with that name.");
  }
  const role: CustomRole = { roleId: generateId(), queueId, name: name!, priorityWeight: priorityWeight! };
  repo.insertCustomRole(role);
  return role;
}

export function updateRole(request: Request, queueId: string, roleId: string, body: unknown): CustomRole {
  requireLinePermission(request, queueId, "createRoles");
  roleIn(queueId, roleId);
  return repo.updateCustomRole(roleId, readRole(body, true))!;
}

export function deleteRole(request: Request, queueId: string, roleId: string): { deleted: true } {
  requireLinePermission(request, queueId, "createRoles");
  roleIn(queueId, roleId);
  repo.deleteCustomRole(roleId);
  return { deleted: true };
}

// Sets which roles a person in line has (send an empty list for none). The line re-orders at once.
export function setPersonRoles(request: Request, queueId: string, entryId: string, body: unknown): QueueEntry {
  const { queue } = requireLinePermission(request, queueId, "assignRoles");
  const roleIds = (body as { roleIds?: unknown } | null)?.roleIds;
  if (!Array.isArray(roleIds) || !roleIds.every((id) => typeof id === "string")) {
    throw new ApiError(400, "VALIDATION_ERROR", "Some fields are invalid.", { roleIds: "Send a list of role ids." });
  }
  const entry = entryIn(queueId, entryId);
  if (!ROLE_STATUSES.has(entry.status)) {
    throw new ApiError(409, "NOT_WAITING", "Priorities can only be set for people still waiting.");
  }
  const unique = [...new Set(roleIds as string[])];
  for (const id of unique) roleIn(queueId, id);

  const before = repo.getEntryPosition(entryId);
  const updated = repo.setEntryRoles(entryId, unique)!;
  const after = repo.getEntryPosition(entryId);
  if (after !== null && after !== before) {
    addNotification(entry.userId, entryId, "QUEUE_UPDATE", `Your position is now ${after} in ${queue.name}.`);
  }
  return updated;
}
