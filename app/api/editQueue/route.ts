import { NextResponse } from "next/server";
import {
  findQueue,
  updateQueue,
  type QueueChanges
} from "@/app/lib/server/repo";

export async function PATCH(req: Request) {
  try {
    const body = await req.json();

    const queueId = body.queueId;

    if (typeof queueId !== "string" || !queueId) {
      return NextResponse.json(
        { error: "Queue ID is required" },
        { status: 400 }
      );
    }

    if (!findQueue(queueId)) {
      return NextResponse.json(
        { error: "Invalid queue ID" },
        { status: 404 }
      );
    }

    const changes: QueueChanges = {};

    if (body.name !== undefined) {
      changes.name = body.name;
    }

    if (body.description !== undefined) {
      changes.description = body.description;
    }

    if (body.expectedDurationMinutes !== undefined) {
      changes.expectedDurationMinutes = body.expectedDurationMinutes;
    }

    if (body.priorityLevel !== undefined) {
      changes.priorityLevel = body.priorityLevel;
    }

    if (body.isOpen !== undefined) {
      changes.isOpen = body.isOpen;
    }

    if (body.maxCapacity !== undefined) {
      changes.maxCapacity = body.maxCapacity;
    }

    const updated = updateQueue(queueId, changes);

    return NextResponse.json(updated, { status: 200 });

  } catch (error) {
    console.error("Queue update error:", error);

    return NextResponse.json(
      { error: "Invalid queue details" },
      { status: 400 }
    );
  }
}