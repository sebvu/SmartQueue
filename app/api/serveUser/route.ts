import { NextResponse } from "next/server";
import { requireUser } from "@/app/lib/server/auth";
import {
  findQueue,
  findOrganization,
  advanceQueue,
  listWaitingOrdered,
} from "@/app/lib/server/repo";
import { addNotification } from "@/app/lib/server/notificationService";
import { ApiError } from "@/app/lib/server/http";

export async function PATCH(request: Request) {
  try {
    const user = requireUser(request);
    const body = await request.json();

    const { queueId } = body;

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

    if (!organization || organization.ownerId !== user.userId) {
      return NextResponse.json(
        { error: "You do not have permission to manage this queue" },
        { status: 403 }
      );
    }

    const result = advanceQueue(queueId);

    // Notify the person now being served, and the person who just moved to position 2.
    if (result.serving) {
      addNotification(result.serving.userId, result.serving.entryId, "STATUS_CHANGE", "It's your turn!");
    }
    const secondWaiting = listWaitingOrdered(queueId)[1];
    if (secondWaiting) {
      addNotification(secondWaiting.userId, secondWaiting.entryId, "QUEUE_UPDATE", "You're almost up!");
    }

    return NextResponse.json(result, { status: 200 });
  } catch (error) {
    if (error instanceof ApiError) {
      return NextResponse.json(
        { error: error.message },
        { status: error.status }
      );
    }

    console.error("Failed to serve next user:", error);
    return NextResponse.json(
      { error: "Failed to serve next user" },
      { status: 500 }
    );
  }
}