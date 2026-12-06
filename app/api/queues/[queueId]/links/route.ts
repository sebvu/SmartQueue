import { created, handle, ok, readJson } from "@/app/lib/server/http";
import { createLink, listLinks } from "@/app/lib/server/joinLinkService";

type Context = { params: Promise<{ queueId: string }> };

// GET: the queue's join links. POST { maxUses?, expiresInHours? }: make a new join link.
// The owner or an admin of the queue may use these.
export const GET = handle(async (request: Request, ctx: Context) => {
  const { queueId } = await ctx.params;
  return ok(await listLinks(request, queueId));
});

export const POST = handle(async (request: Request, ctx: Context) => {
  const { queueId } = await ctx.params;
  return created(await createLink(request, queueId, await readJson(request)));
});
