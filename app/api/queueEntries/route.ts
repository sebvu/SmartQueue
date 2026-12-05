import { NextResponse } from "next/server";
import { requireUser } from "@/app/lib/server/auth";
import {
  findQueue,
  findOrganization,
  hasAdminPermission,
  listEntriesByQueue,
  listWaitingOrdered,
} from "@/app/lib/server/repo";
import { ApiError } from "@/app/lib/server/http";

export async function GET(request: Request) {
  try {
    const user = requireUser(request);

    const { searchParams } = new URL(request.url);
    const queueId = searchParams.get("queueId");

    if (!queueId) {
      return NextResponse.json(
        { error: "queueId is required" },
        { status: 400 }
      );
    }

    const queue = findQueue(queueId);

    if (!queue) {
      return NextResponse.json(
        { error: "Queue not found" },
        { status: 404 }
      );
    }

    const organization = findOrganization(queue.orgId);
    const isOwner = organization?.ownerId === user.userId;
    const isAssignedAdmin = hasAdminPermission(user.userId, queueId);

    if (!isOwner && !isAssignedAdmin) {
      return NextResponse.json(
        { error: "You do not have permission to view this queue" },
        { status: 403 }
      );
    }

    const serving = listEntriesByQueue(queueId, ["SERVING"]);

    // Waiting people in the order they will be served (priority roles first, then who joined first).
    const waiting = [
      ...listEntriesByQueue(queueId, ["FIRST_IN_LINE"]),
      ...listWaitingOrdered(queueId),
    ];

    // People who asked to join a queue that needs approval.
    const pending = listEntriesByQueue(queueId, ["PENDING_APPROVAL"]);

    return NextResponse.json(
      {
        serving,
        waiting,
        pending,
      },
      { status: 200 }
    );
  } catch (error) {
    if (error instanceof ApiError) {
      return NextResponse.json(
        { error: error.message },
        { status: error.status }
      );
    }

    console.error("Failed to retrieve queue entries:", error);
    return NextResponse.json(
      { error: "Failed to retrieve queue entries" },
      { status: 500 }
    );
  }
}