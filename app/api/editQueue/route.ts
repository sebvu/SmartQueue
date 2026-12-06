import { NextResponse } from "next/server";
import { requireUser } from "@/app/lib/server/auth";
import {
  findQueue,
  findOrganization,
  updateQueue,
} from "@/app/lib/server/repo";
import { ApiError } from "@/app/lib/server/http";
import type { QueueChanges } from "@/app/lib/server/repo";

export async function PATCH(request: Request) {
  try {
    const user = await requireUser(request);
    const body = await request.json();

    const { queueId, ...changes } = body;

    if (!queueId) {
      return NextResponse.json(
        { error: "queueId is required" },
        { status: 400 }
      );
    }

    const queue = await findQueue(queueId);

    if (!queue) {
      return NextResponse.json(
        { error: "Queue not found" },
        { status: 404 }
      );
    }

    const organization = await findOrganization(queue.orgId);

    if (!organization || organization.ownerId !== user.userId) {
      return NextResponse.json(
        { error: "You do not have permission to edit this queue" },
        { status: 403 }
      );
    }

    const updatedQueue = await updateQueue(
      queueId,
      changes as QueueChanges
    );

    return NextResponse.json(updatedQueue, { status: 200 });
  } catch (error) {
    if (error instanceof ApiError) {
      return NextResponse.json(
        { error: error.message },
        { status: error.status }
      );
    }

    console.error("Failed to update queue:", error);
    return NextResponse.json(
      { error: "Failed to update queue" },
      { status: 500 }
    );
  }
}