import { requireUser } from "@/app/lib/server/auth";
import { handle, ok } from "@/app/lib/server/http";
import { deleteQueueForOwner } from "@/app/lib/server/organizationService";
import { getQueueDetail } from "@/app/lib/server/queueUserService";

type Context = { params: Promise<{ queueId: string }> };

// One queue, plus the caller's own entry in it (myEntry is null if they are not in it).
export const GET = handle(async (request: Request, ctx: Context) => {
  const user = await requireUser(request);
  const { queueId } = await ctx.params;
  return ok(await getQueueDetail(user.userId, queueId));
});

// DELETE: the owner deletes the queue. It is only marked deleted in the database (nothing is erased),
// and it no longer shows anywhere in the app, reports included. People still in it are taken out and told.
export const DELETE = handle(async (request: Request, ctx: Context) => {
  const { queueId } = await ctx.params;
  return ok(await deleteQueueForOwner(request, queueId));
});
