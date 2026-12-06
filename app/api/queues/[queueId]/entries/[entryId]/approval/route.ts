import { handle, ok, readJson } from "@/app/lib/server/http";
import { decideApproval } from "@/app/lib/server/lineService";

type Context = { params: Promise<{ queueId: string; entryId: string }> };

// POST { approve: true | false }: let a person who asked to join into the line, or decline them.
// The owner, or an admin allowed to approve people for this queue.
export const POST = handle(async (request: Request, ctx: Context) => {
  const { queueId, entryId } = await ctx.params;
  return ok(await decideApproval(request, queueId, entryId, await readJson(request)));
});
