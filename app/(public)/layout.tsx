import { redirect } from "next/navigation";
import { getUserFromCookies } from "@/app/lib/server/pageAuth";
import StandaloneHeader from "@/app/ui/StandaloneHeader";
import SignedInGuard from "@/app/ui/SignedInGuard";

export default async function PublicLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await getUserFromCookies();
  if (user) redirect("/user-dashboard");

  return (
    <>
      <StandaloneHeader />
      <SignedInGuard />
      {children}
    </>
  );
}