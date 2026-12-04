import { NextResponse } from "next/server";
import { insertQueue } from "@/app/lib/server/repo";
import { generateId } from "@/app/lib/server/store";

export async function POST(req: Request) {
  try {
    const body = await req.json();

    if (
      typeof body.orgId !== "string" ||
      typeof body.name !== "string" ||
      typeof body.description !== "string" ||
      !Number.isInteger(body.expectedDurationMinutes) ||
      typeof body.priorityLevel !== "string" ||
      !Number.isInteger(body.maxCapacity)
    ) {
      return NextResponse.json(
        { error: "Invalid queue details" },
        { status: 400 }
      );
    }

    const newQueue = {
      queueId: generateId(),
      serviceId: generateId(),
      orgId: body.orgId,
      name: body.name,
      description: body.description,
      expectedDurationMinutes: body.expectedDurationMinutes,
      priorityLevel: body.priorityLevel,
      isActive: true,
      isOpen: true,
      maxCapacity: body.maxCapacity,
      createdAt: new Date().toISOString()
    };

    insertQueue(newQueue);

    return NextResponse.json(newQueue, { status: 201 });

  } catch (error) {
    console.error("Queue creation error:", error);

    return NextResponse.json(
      { error: "Failed to create queue" },
      { status: 400 }
    );
  }
}