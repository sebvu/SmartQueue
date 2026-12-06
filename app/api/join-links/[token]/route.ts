import { created, handle, ok } from "@/app/lib/server/http";
import { getLinkInfo, useLink } from "@/app/lib/server/joinLinkService";

type Context = { params: Promise<{ token: string }> };

// GET: which queue this link joins and whether it still works. POST: join that queue. Login required.
export const GET = handle(async (request: Request, ctx: Context) => {
  const { token } = await ctx.params;
  return ok(await getLinkInfo(request, token));
});

export const POST = handle(async (request: Request, ctx: Context) => {
  const { token } = await ctx.params;
  return created(await useLink(request, token));
});
