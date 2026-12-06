import { created, handle, ok, readJson } from "@/app/lib/server/http";
import { createRole, listRoles } from "@/app/lib/server/lineService";

type Context = { params: Promise<{ queueId: string }> };

// GET: the queue's priority roles (any staff of the queue).
// POST { name, priorityWeight }: add a role (the owner, or an admin allowed to manage roles).
export const GET = handle(async (request: Request, ctx: Context) => {
  const { queueId } = await ctx.params;
  return ok(await listRoles(request, queueId));
});

export const POST = handle(async (request: Request, ctx: Context) => {
  const { queueId } = await ctx.params;
  return created(await createRole(request, queueId, await readJson(request)));
});
