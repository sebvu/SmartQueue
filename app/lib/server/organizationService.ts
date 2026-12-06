import { LIMITS } from "./config";
import { ApiError } from "./http";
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
