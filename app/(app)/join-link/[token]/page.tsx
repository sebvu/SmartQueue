import type { Metadata } from "next";
import PageClient from "./page-client";

export const metadata: Metadata = { title: "Join queue" };

// The (app) layout already requires a login.
export default async function Page({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  return <PageClient token={token} />;
}
