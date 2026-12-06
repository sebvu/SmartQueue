import { handle, ok, readJson } from "@/app/lib/server/http";
import { removeAdmin, updateAdmin } from "@/app/lib/server/queueAdminService";

type Context = { params: Promise<{ queueId: string; userId: string }> };

// PATCH { canServeEntries?, canRemoveEntries? }: change what this admin may do. DELETE: stop them being an admin.
// Only the owner of the queue's organization may use these.
export const PATCH = handle(async (request: Request, ctx: Context) => {
  const { queueId, userId } = await ctx.params;
  return ok(await updateAdmin(request, queueId, userId, await readJson(request)));
});

export const DELETE = handle(async (request: Request, ctx: Context) => {
  const { queueId, userId } = await ctx.params;
  return ok(await removeAdmin(request, queueId, userId));
});
