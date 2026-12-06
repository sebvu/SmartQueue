import { requireUser } from "@/app/lib/server/auth";
import { handle, ok } from "@/app/lib/server/http";
import { listNotifications } from "@/app/lib/server/notificationService";

export const GET = handle(async (request: Request) => {
  const user = await requireUser(request);
  return ok(await listNotifications(user.userId));
});
