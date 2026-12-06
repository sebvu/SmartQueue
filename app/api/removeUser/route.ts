import { NextResponse } from "next/server";
import { requireLinePermission } from "@/app/lib/server/access";
import { findActiveEntry, setEntryStatus } from "@/app/lib/server/repo";
import { addNotification } from "@/app/lib/server/notificationService";
import { ApiError } from "@/app/lib/server/http";
import type { EntryStatus } from "@/app/lib/server/types";

const ACTIVE_STATUSES: EntryStatus[] = ["PENDING_APPROVAL", "WAITLISTED", "WAITING", "FIRST_IN_LINE", "SERVING"];

// PATCH { queueId, userId }: the organization owner, or an admin assigned to this queue,
// removes a person from the line. (PATCH /api/userQueue is different: it is the logged-in
// person leaving the line themselves.)
export async function PATCH(request: Request) {
  try {
    const body = await request.json();
    const { queueId, userId } = body;

    if (!queueId || typeof queueId !== "string" || !userId || typeof userId !== "string") {
      return NextResponse.json({ error: "queueId and userId are required" }, { status: 400 });
    }

    await requireLinePermission(request, queueId, "remove");

    const entry = await findActiveEntry(userId, queueId, ACTIVE_STATUSES);
    if (!entry) {
      return NextResponse.json({ error: "That person is not in this queue" }, { status: 404 });
    }

    const removed = await setEntryStatus(entry.entryId, "REMOVED", new Date().toISOString());
    await addNotification(entry.userId, entry.entryId, "STATUS_CHANGE", "You were removed from the queue by staff.");

    return NextResponse.json({ message: "Removed from queue", entry: removed }, { status: 200 });
  } catch (error) {
    if (error instanceof ApiError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error("Failed to remove user:", error);
    return NextResponse.json({ error: "Failed to remove user" }, { status: 500 });
  }
}
