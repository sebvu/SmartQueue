import { handle, ok, readJson } from "@/app/lib/server/http";
import { deleteRole, updateRole } from "@/app/lib/server/lineService";

type Context = { params: Promise<{ queueId: string; roleId: string }> };

// PATCH { name?, priorityWeight? }: change a role. DELETE: remove it (people keep their place by join time).
export const PATCH = handle(async (request: Request, ctx: Context) => {
  const { queueId, roleId } = await ctx.params;
  return ok(await updateRole(request, queueId, roleId, await readJson(request)));
});

export const DELETE = handle(async (request: Request, ctx: Context) => {
  const { queueId, roleId } = await ctx.params;
  return ok(await deleteRole(request, queueId, roleId));
});
