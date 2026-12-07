import { handle, ok } from "@/app/lib/server/http";
import { deleteOrganizationForOwner } from "@/app/lib/server/organizationService";

type Context = { params: Promise<{ orgId: string }> };

// DELETE: the owner deletes the organization and all of its queues. They are only marked deleted
// in the database (nothing is erased) and no longer show anywhere in the app, reports included.
export const DELETE = handle(async (request: Request, ctx: Context) => {
  const { orgId } = await ctx.params;
  return ok(await deleteOrganizationForOwner(request, orgId));
});
