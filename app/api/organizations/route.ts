import { requireUser } from "@/app/lib/server/auth";
import { LIMITS } from "@/app/lib/server/config";
import { created, handle, readJson } from "@/app/lib/server/http";
import { createOrganization } from "@/app/lib/server/organizationService";
import { parseBody } from "@/app/lib/server/validation";

// An ordinary account creates an organization it owns.
export const POST = handle(async (request: Request) => {
  const user = await requireUser(request);
  const body = parseBody(await readJson(request), {
    name: { type: "string", maxLength: LIMITS.nameMax },
  });
  return created(await createOrganization(user.userId, body.name));
});