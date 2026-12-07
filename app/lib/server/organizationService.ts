import { requireOrgOwner } from "./access";
import { LIMITS } from "./config";
import { ApiError } from "./http";
import { addNotification } from "./notificationService";
import * as repo from "./repo";
import { generateId } from "./store";
import type { Organization } from "./types";

// An ordinary account creates an organization it owns, with the default capacity.

export async function createOrganization(userId: string, name: unknown): Promise<Organization> {
  const trimmed = typeof name === "string" ? name.trim() : "";
  if (trimmed.length < 1 || trimmed.length > LIMITS.nameMax) {
    throw new ApiError(400, "VALIDATION_ERROR", "Some fields are invalid.", {
      name: `Enter a name of 1 to ${LIMITS.nameMax} characters.`,
    });
  }

  const org: Organization = {
    orgId: generateId(),
    ownerId: userId,
    name: trimmed,
    totalCapacityLimit: 100,
    createdAt: new Date().toISOString(),
  };
  await repo.insertOrganization(org);
  return org;
}

// ---------------------------------------------------------------- deleting (kept in the database)

// Nothing is erased (no hard deletes): the organization and its queues get a deleted date and
// disappear from the app, including reports. Anyone still waiting is taken out and told why.

export async function deleteQueueForOwner(request: Request, queueId: string): Promise<{ deleted: true; queueId: string }> {
  const queue = await repo.findQueue(queueId);
  if (!queue) throw new ApiError(404, "NOT_FOUND", "Queue not found.");
  await requireOrgOwner(request, queue.orgId);
  const ended = (await repo.softDeleteQueue(queueId, new Date().toISOString())) ?? [];
  for (const entry of ended) {
    await addNotification(entry.userId, entry.entryId, "STATUS_CHANGE", `The ${queue.name} queue was closed, so you were taken out of line.`);
  }
  return { deleted: true, queueId };
}

export async function deleteOrganizationForOwner(request: Request, orgId: string): Promise<{ deleted: true; orgId: string }> {
  const { organization } = await requireOrgOwner(request, orgId);
  const ended = (await repo.softDeleteOrganization(organization.orgId, new Date().toISOString())) ?? [];
  for (const { entry, queueName } of ended) {
    await addNotification(entry.userId, entry.entryId, "STATUS_CHANGE", `The ${queueName} queue was closed, so you were taken out of line.`);
  }
  return { deleted: true, orgId };
}
