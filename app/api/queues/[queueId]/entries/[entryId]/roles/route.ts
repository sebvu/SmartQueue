import { handle, ok, readJson } from "@/app/lib/server/http";
import { setPersonRoles } from "@/app/lib/server/lineService";

type Context = { params: Promise<{ queueId: string; entryId: string }> };

// PUT { roleIds: string[] }: set a waiting person's priority roles (empty list for none).
// The owner, or an admin allowed to set priorities for this queue.
export const PUT = handle(async (request: Request, ctx: Context) => {
  const { queueId, entryId } = await ctx.params;
  return ok(await setPersonRoles(request, queueId, entryId, await readJson(request)));
});
