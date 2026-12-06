import { NextResponse } from "next/server";
import { requireUser } from "@/app/lib/server/auth";
import {
  findOrganization,
  insertQueue,
} from "@/app/lib/server/repo";
import { generateId } from "@/app/lib/server/store";
import { ApiError } from "@/app/lib/server/http";
import type { Queue } from "@/app/lib/server/types";

export async function POST(request: Request) {
  try {
    const user = await requireUser(request);
    const body = await request.json();

    const {
      orgId,
      name,
      description,
      expectedDurationMinutes,
      priorityLevel,
      maxCapacity,
    } = body;

    if (
      !orgId ||
      !name ||
      typeof expectedDurationMinutes !== "number" ||
      expectedDurationMinutes <= 0
    ) {
      return NextResponse.json(
        { error: "Missing or invalid queue information" },
        { status: 400 }
      );
    }

    const organization = await findOrganization(orgId);

    if (!organization || organization.ownerId !== user.userId) {
      return NextResponse.json(
        { error: "You do not have permission to create a queue for this organization" },
        { status: 403 }
      );
    }

    const newQueue: Queue = {
      queueId: generateId(),
      serviceId: generateId(),
      orgId,
      name,
      description: description ?? "",
      expectedDurationMinutes,
      priorityLevel: priorityLevel ?? "LOW",
      isActive: true,
      isOpen: true,
      maxCapacity: maxCapacity ?? 50,
      createdAt: new Date().toISOString(),
    };

    await insertQueue(newQueue);

    return NextResponse.json(newQueue, { status: 201 });
  } catch (error) {
    if (error instanceof ApiError) {
      return NextResponse.json(
        { error: error.message },
        { status: error.status }
      );
    }

    console.error("Failed to create queue:", error);
    return NextResponse.json(
      { error: "Failed to create queue" },
      { status: 500 }
    );
  }
}