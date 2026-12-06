import { NextResponse } from "next/server";

import { requireUser } from "@/app/lib/server/auth";
import { ApiError } from "@/app/lib/server/http";

import {
  findQueue,
  findActiveEntry,
  insertEntry,
  setEntryStatus,
  getEntryPosition,
  countEntries,
} from "@/app/lib/server/repo";

import { generateId } from "@/app/lib/server/store";

import type { QueueEntry, EntryStatus } from "@/app/lib/server/types";

const ACTIVE_STATUSES: EntryStatus[] = [
  "PENDING_APPROVAL",
  "WAITLISTED",
  "WAITING",
  "FIRST_IN_LINE",
  "SERVING",
];

function handleError(error: unknown, message: string) {
  if (error instanceof ApiError) {
    return NextResponse.json(
      { error: error.message },
      { status: error.status }
    );
  }

  console.error(message, error);

  return NextResponse.json(
    { error: message },
    { status: 500 }
  );
}

// GET: Get the logged-in user's entry and position in a queue.
export async function GET(request: Request) {
  try {
    const user = await requireUser(request);

    const { searchParams } = new URL(request.url);
    const queueId = searchParams.get("queueId");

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

    const entry = await findActiveEntry(
      user.userId,
      queueId,
      ACTIVE_STATUSES
    );

    if (!entry) {
      return NextResponse.json(
        { entry: null, position: null },
        { status: 200 }
      );
    }

    const position = await getEntryPosition(entry.entryId);

    return NextResponse.json(
      {
        entry,
        position,
      },
      { status: 200 }
    );
  } catch (error) {
    return handleError(error, "Failed to retrieve queue entry");
  }
}

// POST: Join a queue.
export async function POST(request: Request) {
  try {
    const user = await requireUser(request);
    const body = await request.json();

    const { queueId, roleIds = [] } = body;

    if (!queueId || typeof queueId !== "string") {
      return NextResponse.json(
        { error: "A valid queueId is required" },
        { status: 400 }
      );
    }

    if (
      !Array.isArray(roleIds) ||
      !roleIds.every((id) => typeof id === "string")
    ) {
      return NextResponse.json(
        { error: "roleIds must be an array of strings" },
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

    if (!queue.isActive || !queue.isOpen) {
      return NextResponse.json(
        { error: "This queue is currently closed" },
        { status: 400 }
      );
    }

    // Prevent the same user from joining the same queue multiple times.
    const existingEntry = await findActiveEntry(
      user.userId,
      queueId,
      ACTIVE_STATUSES
    );

    if (existingEntry) {
      return NextResponse.json(
        {
          error: "You already have an active entry in this queue",
          entry: existingEntry,
        },
        { status: 409 }
      );
    }

    // Check the queue's capacity.
    const currentCount = await countEntries(queueId, ACTIVE_STATUSES);

    if (currentCount >= queue.maxCapacity) {
      return NextResponse.json(
        { error: "This queue has reached its maximum capacity" },
        { status: 409 }
      );
    }

    const newEntry: QueueEntry = {
      entryId: generateId(),
      userId: user.userId,
      queueId,
      joinedAt: new Date().toISOString(),
      endedAt: null,
      status: queue.requiresApproval ? "PENDING_APPROVAL" : "WAITING",
      roleIds,
    };

    await insertEntry(newEntry);

    const position = await getEntryPosition(newEntry.entryId);

    return NextResponse.json(
      {
        message: "Successfully joined queue",
        entry: newEntry,
        position,
      },
      { status: 201 }
    );
  } catch (error) {
    return handleError(error, "Failed to join queue");
  }
}

// PATCH: Leave a queue.
export async function PATCH(request: Request) {
  try {
    const user = await requireUser(request);
    const body = await request.json();

    const { queueId } = body;

    if (!queueId || typeof queueId !== "string") {
      return NextResponse.json(
        { error: "A valid queueId is required" },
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

    // Find the entry belonging to the authenticated user.
    const entry = await findActiveEntry(
      user.userId,
      queueId,
      ACTIVE_STATUSES
    );

    if (!entry) {
      return NextResponse.json(
        { error: "You do not have an active entry in this queue" },
        { status: 404 }
      );
    }

    if (entry.status === "SERVING") {
      return NextResponse.json(
        { error: "You cannot leave while currently being served" },
        { status: 400 }
      );
    }

    const updatedEntry = await setEntryStatus(
      entry.entryId,
      "CANCELLED",
      new Date().toISOString()
    );

    return NextResponse.json(
      {
        message: "Successfully left queue",
        entry: updatedEntry,
      },
      { status: 200 }
    );
  } catch (error) {
    return handleError(error, "Failed to leave queue");
  }
}