import type { Metadata } from "next";
import { permanentRedirect } from "next/navigation";

export const metadata: Metadata = { title: "Admin" };

export default function Page() {
  permanentRedirect("/user-dashboard");
}
