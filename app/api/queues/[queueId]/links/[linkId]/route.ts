import { handle, ok } from "@/app/lib/server/http";
import { revokeLink } from "@/app/lib/server/joinLinkService";

type Context = { params: Promise<{ queueId: string; linkId: string }> };

// DELETE: turn a join link off. It stays in the list, marked as revoked.
export const DELETE = handle(async (request: Request, ctx: Context) => {
  const { queueId, linkId } = await ctx.params;
  return ok(await revokeLink(request, queueId, linkId));
});
