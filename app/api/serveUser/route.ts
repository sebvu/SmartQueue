import { NextResponse } from "next/server";
import { requireLinePermission } from "@/app/lib/server/access";
import { advanceQueue, listWaitingOrdered } from "@/app/lib/server/repo";
import { addNotification } from "@/app/lib/server/notificationService";
import { ApiError } from "@/app/lib/server/http";

export async function PATCH(request: Request) {
  try {
    const body = await request.json();

    const { queueId } = body;

    if (!queueId) {
      return NextResponse.json(
        { error: "queueId is required" },
        { status: 400 }
      );
    }

    // The organization owner, or an admin assigned to this queue, may serve the next person.
    await requireLinePermission(request, queueId, "serve");

    const result = await advanceQueue(queueId);

    // Notify the person now being served, and the person who just moved to position 2.
    if (result.serving) {
      await addNotification(result.serving.userId, result.serving.entryId, "STATUS_CHANGE", "It's your turn!");
    }
    const secondWaiting = (await listWaitingOrdered(queueId))[1];
    if (secondWaiting) {
      await addNotification(secondWaiting.userId, secondWaiting.entryId, "QUEUE_UPDATE", "You're almost up!");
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