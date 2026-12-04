import { requireUser } from "@/app/lib/server/auth";
import { handle, ok } from "@/app/lib/server/http";
import { buildSession } from "@/app/lib/server/sessionService";

export const GET = handle((request: Request) => ok(buildSession(requireUser(request).userId)));
