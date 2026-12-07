import type { Metadata } from "next";
import { ensureSession } from "@/app/lib/server/pageAuth";
import AssistantPage from "./page-client";

export const metadata: Metadata = { title: "Queue assistant" };

export default async function Page() {
  await ensureSession();
  return <AssistantPage />;
}
