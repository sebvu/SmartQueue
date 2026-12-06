import { requireUser } from "@/app/lib/server/auth";
import { handle, ok } from "@/app/lib/server/http";
import { markAllNotificationsRead } from "@/app/lib/server/notificationService";

export const POST = handle(async (request: Request) => {
  const user = await requireUser(request);
  return ok(await markAllNotificationsRead(user.userId));
});
