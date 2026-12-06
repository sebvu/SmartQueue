import { created, handle, ok, readJson } from "@/app/lib/server/http";
import { addAdmin, listAdmins } from "@/app/lib/server/queueAdminService";

type Context = { params: Promise<{ queueId: string }> };

// GET: the queue's admins and what each may do. POST { email, canServeEntries?, canRemoveEntries? }: add an admin.
// Only the owner of the queue's organization may use these.
export const GET = handle(async (request: Request, ctx: Context) => {
  const { queueId } = await ctx.params;
  return ok(await listAdmins(request, queueId));
});

export const POST = handle(async (request: Request, ctx: Context) => {
  const { queueId } = await ctx.params;
  return created(await addAdmin(request, queueId, await readJson(request)));
});
