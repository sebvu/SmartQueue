import { requireUser } from "@/app/lib/server/auth";
import { handle, ok } from "@/app/lib/server/http";
import { getMyCurrentEntries } from "@/app/lib/server/myEntriesService";

export const GET = handle(async (request: Request) => {
  const user = await requireUser(request);
  return ok(await getMyCurrentEntries(user.userId));
});
