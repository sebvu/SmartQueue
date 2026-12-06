import { NextResponse } from "next/server";
import { requireUser } from "@/app/lib/server/auth";
import { listQueues, listOwnedOrgIds, listAdminQueueIds } from "@/app/lib/server/repo";
import { ApiError } from "@/app/lib/server/http";

export async function GET(request: Request) {
  try {
    const user = await requireUser(request);

    const ownedOrgIds = new Set(await listOwnedOrgIds(user.userId));
    const adminQueueIds = new Set(await listAdminQueueIds(user.userId));

    const queues = (await listQueues()).filter(
      (queue) =>
        ownedOrgIds.has(queue.orgId) ||
        adminQueueIds.has(queue.queueId)
    );

    return NextResponse.json(queues, { status: 200 });
  } catch (error) {
    if (error instanceof ApiError) {
      return NextResponse.json(
        { error: error.message },
        { status: error.status }
      );
    }

    console.error("Failed to retrieve queues:", error);
    return NextResponse.json(
      { error: "Failed to retrieve queues" },
      { status: 500 }
    );
  }
}