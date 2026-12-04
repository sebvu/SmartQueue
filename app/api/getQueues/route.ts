import { NextResponse } from "next/server";
import { listQueues } from "@/app/lib/server/repo";

export async function GET() {
  try {
    const queues = listQueues();

    return NextResponse.json(queues, { status: 200 });

  } catch (error) {
    console.error("Error retrieving queues:", error);

    return NextResponse.json(
      { error: "Failed to retrieve queues" },
      { status: 500 }
    );
  }
}