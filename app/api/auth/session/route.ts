import { requireUser } from "@/app/lib/server/auth";
import { handle, ok } from "@/app/lib/server/http";
import { buildSession } from "@/app/lib/server/sessionService";

export const GET = handle(async (request: Request) => ok(await buildSession((await requireUser(request)).userId)));
