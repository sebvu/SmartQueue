
import { NextResponse } from "next/server";
import {
  findQueue,
  listEntriesByQueue,
  listWaitingOrdered,
} from "@/app/lib/server/repo";

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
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

    const serving = listEntriesByQueue(queueId, ["SERVING"]);
    const waiting = listWaitingOrdered(queueId);

    return NextResponse.json(
      { serving, waiting },
      { status: 200 }
    );
  } catch (error) {
    console.error("Failed to retrieve queue entries:", error);

    return NextResponse.json(
      { error: "Failed to retrieve queue entries" },
      { status: 500 }
    );
  }
}
