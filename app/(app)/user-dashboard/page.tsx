import { ensureSession } from "@/app/lib/server/pageAuth";
import PageClient from "./page-client";

export default async function Page() {
  await ensureSession();
  return <PageClient />;
}
