import { redirect } from "next/navigation";
import { getUserFromCookies } from "@/app/lib/server/pageAuth";

// The address people share (and the QR code points to). Logged-in people go straight to the
// join screen; everyone else signs in first and comes back here.
export default async function JoinLinkEntry({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const safe = encodeURIComponent(token);
  const user = await getUserFromCookies();
  if (!user) redirect(`/registration?next=${encodeURIComponent(`/join/${safe}`)}`);
  redirect(`/join-link/${safe}`);
}
