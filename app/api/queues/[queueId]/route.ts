import { requireOrgOwner } from "@/app/lib/server/access";
import { requireUser } from "@/app/lib/server/auth";
import { ApiError, handle, ok } from "@/app/lib/server/http";
import * as repo from "@/app/lib/server/repo";
import { getQueueDetail } from "@/app/lib/server/queueUserService";

type Context = { params: Promise<{ queueId: string }> };

// One queue, plus the caller's own entry in it (myEntry is null if they are not in it).
export const GET = handle(async (request: Request, ctx: Context) => {
  const user = await requireUser(request);
  const { queueId } = await ctx.params;
  return ok(await getQueueDetail(user.userId, queueId));
});

// DELETE: remove the queue for good. Only the owner of its organization may do this.
// Its visits, admins and join links are removed with it, so they also leave the reports.
export const DELETE = handle(async (request: Request, ctx: Context) => {
  const { queueId } = await ctx.params;
  const queue = await repo.findQueue(queueId);
  if (!queue) throw new ApiError(404, "NOT_FOUND", "Queue not found.");
  await requireOrgOwner(request, queue.orgId);
  await repo.deleteQueue(queueId);
  return ok({ deleted: true, queueId });
});
