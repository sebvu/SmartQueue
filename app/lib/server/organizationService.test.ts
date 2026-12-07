import { beforeEach, describe, expect, it } from "vitest";
import { LIMITS } from "./config";
import { ApiError } from "./http";
import { createOrganization } from "./organizationService";
import * as repo from "./repo";
import { buildSession } from "./sessionService";
import { resetStore } from "./store";

beforeEach(async () => {
  await resetStore();
});

function errorOf(promise: Promise<unknown>): Promise<ApiError> {
  return promise.then(
    () => {
      throw new Error("Expected the call to fail.");
    },
    (err: unknown) => {
      expect(err).toBeInstanceOf(ApiError);
      return err as ApiError;
    }
  );
}

describe("createOrganization", () => {
  it("trims the name, sets the owner and the default capacity, and stores the row", async () => {
    const org = await createOrganization("u3", "  Sam's Fair  ");

    expect(org.name).toBe("Sam's Fair");
    expect(org.ownerId).toBe("u3");
    expect(org.totalCapacityLimit).toBe(100);
    expect(org.orgId).toBeTruthy();
    expect(await repo.findOrganization(org.orgId)).toEqual(org);
  });

  it("lets one user own more than one organization", async () => {
    const first = await createOrganization("u3", "First");
    const second = await createOrganization("u3", "Second");

    expect(second.orgId).not.toBe(first.orgId);
    expect(await repo.findOrganization(first.orgId)).toEqual(first);
    expect(await repo.findOrganization(second.orgId)).toEqual(second);
    expect((await buildSession("u3")).organizations).toHaveLength(2);
  });

  it("rejects a blank name", async () => {
    const err = await errorOf(createOrganization("u3", "   "));

    expect(err.status).toBe(400);
    expect(err.fields?.name).toBeTruthy();
  });

  it("rejects a name over the limit", async () => {
    const err = await errorOf(createOrganization("u3", "x".repeat(LIMITS.nameMax + 1)));

    expect(err.status).toBe(400);
    expect(err.fields?.name).toBeTruthy();
  });

  it("accepts a name that is at the limit before trimming", async () => {
    const org = await createOrganization("u3", `${"x".repeat(LIMITS.nameMax)}  `);

    expect(org.name).toHaveLength(LIMITS.nameMax);
  });

  it("makes the new organization manageable in the session", async () => {
    await createOrganization("u3", "Sam's Fair");

    const snapshot = await buildSession("u3");
    expect(snapshot.canManage).toBe(true);
    expect(snapshot.organizations).toEqual([
      expect.objectContaining({ name: "Sam's Fair", role: "OWNER" }),
    ]);
  });
});
