import type { Metadata } from "next";
import { ensureSession } from "@/app/lib/server/pageAuth";
import PageClient from "./page-client";

export const metadata: Metadata = { title: "Queue status" };

export default async function Page() {
  await ensureSession();
  return <PageClient />;
}
